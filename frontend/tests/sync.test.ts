import assert from "node:assert/strict";
import { test } from "node:test";
import { getSchema } from "@tiptap/core";
import { collab } from "prosemirror-collab";
import { EditorState } from "@tiptap/pm/state";
import { Step } from "@tiptap/pm/transform";
import StarterKit from "@tiptap/starter-kit";
import { mergeChanges, unsentSteps, versionOf } from "../src/lib/collaboration.ts";
import { safeNext } from "../src/lib/session.ts";
import { Syncer, type Change, type Reply, type SaveState } from "../src/lib/syncer.ts";

const schema = getSchema([StarterKit]);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
/** Waits for an outcome rather than a time, so a busy machine cannot fail a test. */
async function until(done: () => boolean) {
  for (const end = Date.now() + 5000; !done() && Date.now() < end; ) await wait(5);
}

/** The API's rule in a few lines: save operations only if they build on the latest revision. */
class Server {
  doc = schema.nodeFromJSON({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "middle" }] }] });
  log: { step: unknown; clientId: string }[] = [];
  fail: object[] = [];
  resync = false;
  calls = 0;
  async sync(version: number, clientId: string, steps: unknown[] = []): Promise<Reply> {
    this.calls++;
    await wait(Math.random() * 4);
    const failure = this.fail.shift();
    if (failure) throw failure;
    const accepted = steps.length > 0 && version === this.log.length;
    if (accepted) for (const json of steps) {
      this.doc = Step.fromJSON(schema, json as object).apply(this.doc).doc!;
      this.log.push({ step: json, clientId });
    }
    const changes: Change[] = this.log.slice(version).map(({ step, clientId }) => ({ steps: [step], clientId }));
    return { accepted, changes, resync: this.resync, revision: this.log.length, editedBy: "Arjun" };
  }
}

function person(server: Server, clientId: string) {
  let state = EditorState.create({ schema, doc: server.doc, plugins: [collab({ version: server.log.length, clientID: clientId })] });
  const states: SaveState[] = [];
  let reloads = 0;
  const syncer = new Syncer<Reply>({
    delay: 3,
    retryDelay: 5,
    unsent: () => unsentSteps(state),
    send: (steps) => server.sync(versionOf(state), clientId, steps),
    receive: (changes) => { const tr = mergeChanges(state, changes); if (tr) state = state.apply(tr); },
    reload: async () => { reloads++; },
    onReply: () => {},
    onState: (s) => states.push(s),
  });
  return {
    syncer,
    states,
    get text() { return state.doc.textContent; },
    get reloads() { return reloads; },
    type(at: "start" | "end", text: string) {
      state = state.apply(state.tr.insertText(text, at === "start" ? 1 : state.doc.content.size - 1));
      syncer.changed();
    },
  };
}

test("two people typing at once end up with the same text, and nothing is lost", async () => {
  const server = new Server();
  const [maya, arjun] = [person(server, "maya"), person(server, "arjun")];
  for (let i = 0; i < 25; i++) {
    maya.type("start", "M");
    arjun.type("end", "A");
    await wait(Math.random() * 5);
  }
  await Promise.all([maya.syncer.flush(), arjun.syncer.flush()]);
  await Promise.all([maya.syncer.sync(), arjun.syncer.sync()]);
  assert.equal(maya.text, server.doc.textContent);
  assert.equal(arjun.text, server.doc.textContent);
  assert.equal(server.doc.textContent.replace(/[^MA]/g, "").length, 50);
  assert.ok(server.doc.textContent.includes("middle"));
  assert.equal(maya.syncer.isClean, true);
});

test("fast typing is sent in batches, not one request per key", async () => {
  const server = new Server();
  const maya = person(server, "maya");
  for (let i = 0; i < 30; i++) maya.type("end", "x");
  await until(() => maya.syncer.isClean);
  assert.ok(server.calls <= 3);
  assert.equal(server.doc.textContent, `middle${"x".repeat(30)}`);
  assert.deepEqual(maya.states.at(-1), { kind: "saved" });
});

test("an answer lost on the way back does not save the change twice", async () => {
  const server = new Server();
  const maya = person(server, "maya");
  const real = server.sync.bind(server);
  let lost = false;
  server.sync = async (...args) => {
    const reply = await real(...args);
    if (!lost) { lost = true; throw { status: 0, message: "offline" }; }
    return reply;
  };
  maya.type("end", "!");
  await until(() => maya.syncer.isClean);
  assert.equal(server.doc.textContent, "middle!");
  assert.equal(maya.text, "middle!");
  assert.deepEqual(maya.states.at(-1), { kind: "saved" });
});

test("a lost connection is retried without more typing", async () => {
  const server = new Server();
  server.fail = [{ status: 0 }, { status: 503 }];
  const maya = person(server, "maya");
  maya.type("end", "kept");
  await until(() => maya.syncer.isClean);
  assert.ok(maya.states.some((s) => s.kind === "error" && s.retrying));
  assert.equal(server.doc.textContent, "middlekept");
});

test("a replaced document reloads quietly, or asks if there is unsent text", async () => {
  const server = new Server();
  server.resync = true;
  const reader = person(server, "reader");
  await reader.syncer.sync();
  assert.equal(reader.reloads, 1);

  const writer = person(server, "writer");
  writer.type("end", "unsent");
  await writer.syncer.flush();
  assert.deepEqual(writer.states.at(-1), { kind: "conflict", revision: 0 + server.log.length, editedBy: "Arjun" });
  assert.equal(writer.reloads, 0);
  const calls = server.calls;
  writer.type("end", "more");
  await wait(30);
  assert.equal(server.calls, calls);
});

test("an ordinary check does not count as unsaved work", async () => {
  const maya = person(new Server(), "maya");
  const checking = maya.syncer.sync();
  assert.equal(maya.syncer.isClean, true);
  await checking;
});

test("an answer about a document that has since been replaced is ignored", async () => {
  const server = new Server();
  const maya = person(server, "maya");
  maya.type("end", "x");
  const sending = maya.syncer.flush();
  maya.syncer.reset();
  const before = maya.states.length;
  await sending;
  assert.equal(maya.states.length, before);
});

test("signing in only ever leads to a page on this site", () => {
  const home = "https://quire.example";
  assert.equal(safeNext("/d/1?x=2", home), "/d/1?x=2");
  for (const bad of ["//evil.example", "/\\evil.example", "/\t/evil.example", "https://evil.example", "javascript:alert(1)", null]) assert.equal(safeNext(bad, home), "/");
});

test("losing access stops saving; refused content waits for a change", async () => {
  const server = new Server();
  server.fail = [{ status: 404, message: "gone" }];
  const lost = person(server, "lost");
  lost.type("end", "x");
  await lost.syncer.flush();
  assert.deepEqual(lost.states.at(-1), { kind: "blocked", message: "gone" });

  server.fail = [{ status: 413, message: "too long" }];
  const refused = person(server, "refused");
  refused.type("end", "x");
  await refused.syncer.flush();
  const calls = server.calls;
  await wait(40);
  assert.equal(server.calls, calls);
  assert.deepEqual(refused.states.at(-1), { kind: "error", message: "too long", retrying: false });
});
