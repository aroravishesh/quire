"use client";

import { useEditorState, type Editor } from "@tiptap/react";
import { cn } from "@/lib/utils";

/** The document's headings, for finding your way around. Shown when there is room and something to show. */
export function Outline({ editor }: { editor: Editor }) {
  const headings = useEditorState({
    editor,
    selector: ({ editor: e }) => {
      const found: { text: string; level: number; pos: number }[] = [];
      e.state.doc.forEach((node, pos) => { if (node.type.name === "heading" && node.textContent.trim()) found.push({ text: node.textContent, level: node.attrs.level, pos }); });
      return found;
    },
  });
  if (headings.length < 2) return null;
  const top = Math.min(...headings.map((h) => h.level));
  return (
    <nav aria-label="Outline" className="no-print sticky top-0 hidden w-48 shrink-0 self-start pt-2 min-[1200px]:block">
      <p className="mb-2 text-xs font-semibold text-subtle">In this document</p>
      <ul className="space-y-0.5 border-l">
        {headings.map(({ text, level, pos }) => (
          <li key={pos}>
            <button
              type="button"
              onClick={() => (editor.view.nodeDOM(pos) as HTMLElement | null)?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" })}
              className={cn("-ml-px w-full truncate border-l border-transparent py-1 pr-2 text-left text-[13px] text-muted-foreground hover:border-foreground hover:text-foreground", ["pl-3", "pl-6", "pl-9"][level - top])}
            >
              {text}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
