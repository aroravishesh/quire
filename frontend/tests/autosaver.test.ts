import assert from "node:assert/strict";
import { test } from "node:test";
import { Autosaver, type SaveState } from "../src/lib/autosaver.ts";

type Call = { content: string; base: number; overwrite: boolean };

/** An autosaver whose server answers are given in order; an Error or failure object is thrown. */
function make(answers: unknown[] = []) {
  const calls: Call[] = [];
  const states: SaveState[] = [];
  const saver = new Autosaver<string>({
    revision: 1,
    delay: 5,
    retryDelay: 5,
    onState: (s) => states.push(s),
    save: async (content, base, overwrite) => {
      calls.push({ content, base, overwrite });
      await new Promise((r) => setTimeout(r, 5));
      const answer = answers.shift();
      if (answer) throw answer;
      return { revision: base + 1 };
    },
  });
  return { saver, calls, states, last: () => states.at(-1) };
}
const conflict = { status: 409, code: "REVISION_CONFLICT", details: { revision: 7, editedBy: { name: "Arjun" } } };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

test("typing quickly sends one save, with the latest text", async () => {
  const { saver, calls, last } = make();
  for (const t of ["a", "ab", "abc"]) saver.change(() => t);
  assert.equal(saver.isClean, false);
  await wait(60);
  assert.deepEqual(calls, [{ content: "abc", base: 1, overwrite: false }]);
  assert.deepEqual(last(), { kind: "saved" });
  assert.equal(saver.isClean, true);
});

test("text typed during a save is sent afterwards, on top of the new revision", async () => {
  const { saver, calls } = make();
  saver.change(() => "one");
  const saving = saver.flush();
  saver.change(() => "two");
  await saving;
  assert.deepEqual(calls.map((c) => [c.content, c.base]), [["one", 1], ["two", 2]]);
});

test("a conflict stops saving until the person keeps their version", async () => {
  const { saver, calls, last } = make([conflict]);
  saver.change(() => "mine");
  await saver.flush();
  assert.deepEqual(last(), { kind: "conflict", revision: 7, editedBy: "Arjun" });

  saver.change(() => "mine, longer");
  await saver.flush();
  await wait(30);
  assert.equal(calls.length, 1);

  await saver.keepMine();
  assert.deepEqual(calls[1], { content: "mine, longer", base: 7, overwrite: true });
  assert.deepEqual(last(), { kind: "saved" });
});

test("choosing their version drops ours", async () => {
  const { saver, calls } = make([conflict]);
  saver.change(() => "mine");
  await saver.flush();
  saver.accept(7);
  await wait(30);
  assert.equal(calls.length, 1);
  assert.equal(saver.revision, 7);
  assert.equal(saver.isClean, true);
});

test("a lost connection is retried without more typing", async () => {
  const { saver, calls, states, last } = make([{ status: 0 }, { status: 503 }]);
  saver.change(() => "kept");
  await saver.flush();
  assert.equal(states.at(-1)?.kind, "error");
  await wait(120);
  assert.equal(calls.length, 3);
  assert.deepEqual(last(), { kind: "saved" });
});

test("losing access stops saving; refused content waits for a change", async () => {
  const lost = make([{ status: 404, message: "gone" }]);
  lost.saver.change(() => "x");
  await lost.saver.flush();
  assert.deepEqual(lost.last(), { kind: "blocked", message: "gone" });

  const refused = make([{ status: 413, message: "too long" }]);
  refused.saver.change(() => "x");
  await refused.saver.flush();
  await wait(40);
  assert.equal(refused.calls.length, 1);
  assert.deepEqual(refused.last(), { kind: "error", message: "too long", retrying: false });
});
