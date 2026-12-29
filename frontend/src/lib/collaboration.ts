import { Extension, type Editor } from "@tiptap/core";
import { collab, getVersion, receiveTransaction, sendableSteps } from "prosemirror-collab";
import type { Schema } from "@tiptap/pm/model";
import { Plugin, PluginKey, type EditorState, type Transaction } from "@tiptap/pm/state";
import { Step } from "@tiptap/pm/transform";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { Change } from "./syncer";

/** Sent in one request at most; the rest follows in the next. */
const MAX_STEPS = 500;

export const unsentSteps = (state: EditorState) => sendableSteps(state)?.steps.slice(0, MAX_STEPS).map((step) => step.toJSON()) ?? null;
export const versionOf = (state: EditorState) => getVersion(state);

/** Other people's operations, with this editor's unsent ones moved on top of them. */
export function mergeChanges(state: EditorState, changes: Change[]): Transaction | null {
  if (!changes.length) return null;
  const schema: Schema = state.schema;
  const steps = changes.flatMap((c) => c.steps.map((json) => Step.fromJSON(schema, json)));
  const clients = changes.flatMap((c) => c.steps.map(() => c.clientId));
  return receiveTransaction(state, steps, clients, { mapSelectionBackward: true });
}

export const Collaboration = Extension.create<{ version: number; clientId: string }>({
  name: "collaboration",
  addOptions: () => ({ version: 1, clientId: "" }),
  addProseMirrorPlugins() {
    return [collab({ version: this.options.version, clientID: this.options.clientId })];
  },
});

/** Shows a different document state from the server, and counts operations from there. */
export function replaceDocument(editor: Editor, content: object, version: number, clientId: string) {
  editor.unregisterPlugin("collab");
  editor.chain().setMeta("addToHistory", false).setContent(content, { emitUpdate: false }).run();
  editor.registerPlugin(collab({ version, clientID: clientId }));
}

export type RemoteCursor = { id: string; name: string; color: string; cursor: { anchor: number; head: number } | null };

const cursorKey = new PluginKey<DecorationSet>("remoteCursors");
export const cursorMeta = (cursors: RemoteCursor[]) => [cursorKey, cursors] as const;

function caret({ name, color }: RemoteCursor) {
  const element = document.createElement("span");
  element.className = "remote-caret";
  element.style.setProperty("--person", color);
  const label = document.createElement("span");
  label.textContent = name.split(" ")[0];
  element.append(label);
  return element;
}

/** Other people's cursors and selections, drawn over the text and never saved in it. */
export const RemoteCursors = Extension.create({
  name: "remoteCursors",
  addProseMirrorPlugins: () => [
    new Plugin<DecorationSet>({
      key: cursorKey,
      state: {
        init: () => DecorationSet.empty,
        apply(tr, old) {
          const cursors: RemoteCursor[] | undefined = tr.getMeta(cursorKey);
          if (!cursors) return old.map(tr.mapping, tr.doc);
          const end = tr.doc.content.size;
          return DecorationSet.create(tr.doc, cursors.flatMap((person) => {
            if (!person.cursor) return [];
            const head = Math.min(person.cursor.head, end);
            const anchor = Math.min(person.cursor.anchor, end);
            const marks = [Decoration.widget(head, () => caret(person), { key: `${person.id}-${person.color}`, side: 10 })];
            if (anchor !== head) marks.push(Decoration.inline(Math.min(anchor, head), Math.max(anchor, head), { style: `background-color: ${person.color}33` }));
            return marks;
          }));
        },
      },
      props: { decorations: (state) => cursorKey.getState(state) },
    }),
  ],
});
