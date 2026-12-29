import { Extension } from "@tiptap/core";
import type { Node } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";

export type Quote = { id: string; quote: string };
type State = { quotes: Quote[]; active: string | null; marks: DecorationSet };

const key = new PluginKey<State>("commentMarks");

/** Where a quote is now, or null if its words have changed. Quotes never span two paragraphs. */
export function findQuote(doc: Node, quote: string): { from: number; to: number } | null {
  let found: { from: number; to: number } | null = null;
  doc.descendants((node, pos) => {
    if (found) return false;
    if (!node.isTextblock) return true;
    // One character for each position, so an offset in the text is an offset in the document.
    const at = node.textBetween(0, node.content.size, undefined, "\ufffc").indexOf(quote);
    if (at >= 0) found = { from: pos + 1 + at, to: pos + 1 + at + quote.length };
    return false;
  });
  return found;
}

function draw(doc: Node, quotes: Quote[], active: string | null) {
  return DecorationSet.create(doc, quotes.flatMap(({ id, quote }) => {
    const range = quote && findQuote(doc, quote);
    return range ? [Decoration.inline(range.from, range.to, { class: id === active ? "comment-mark active" : "comment-mark", "data-comment": id })] : [];
  }));
}

/**
 * Highlights the words that open comments are about. These are drawn over the
 * text and never saved in it, so people who can only comment leave it unchanged.
 */
export const CommentMarks = Extension.create({
  name: "commentMarks",
  addProseMirrorPlugins: () => [
    new Plugin<State>({
      key,
      state: {
        init: (_, { doc }) => ({ quotes: [], active: null, marks: draw(doc, [], null) }),
        apply(tr, old) {
          const next: Pick<State, "quotes" | "active"> | undefined = tr.getMeta(key);
          if (!next && !tr.docChanged) return old;
          const { quotes, active } = next ?? old;
          return { quotes, active, marks: draw(tr.doc, quotes, active) };
        },
      },
      props: { decorations: (state) => key.getState(state)?.marks },
    }),
  ],
});

export const commentMeta = (quotes: Quote[], active: string | null) => [key, { quotes, active }] as const;
