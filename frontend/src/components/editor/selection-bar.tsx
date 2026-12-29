"use client";

import type { Editor } from "@tiptap/react";
import { Bold, Highlighter, Italic, MessageSquarePlus, Underline } from "lucide-react";
import { useEffect, useState } from "react";

type Spot = { x: number; y: number; quote: string };

/** The words selected in the document, cut at the first paragraph, and where they are on screen. */
function selectedIn(root: HTMLElement): Spot | null {
  const selection = window.getSelection();
  if (!selection?.rangeCount || selection.isCollapsed) return null;
  const range = selection.getRangeAt(0);
  if (!root.contains(range.commonAncestorContainer)) return null;
  const quote = selection.toString().split(/[\n\t]/).map((s) => s.trim()).find(Boolean)?.slice(0, 200).trim();
  const box = range.getBoundingClientRect();
  if (!quote || !box.width) return null;
  return { x: Math.min(Math.max(box.left + box.width / 2, 130), innerWidth - 130), y: Math.max(box.top - 52, 8), quote };
}

/** Floats over selected text. Someone who can only comment sees just the comment button. */
export function SelectionBar({ editor, canEdit, onComment }: { editor: Editor; canEdit: boolean; onComment: (quote: string) => void }) {
  const [spot, setSpot] = useState<Spot | null>(null);
  useEffect(() => {
    let pressed = false;
    const place = () => { if (!pressed) setSpot(selectedIn(editor.view.dom)); };
    const down = () => { pressed = true; };
    const up = () => { pressed = false; setTimeout(place); };
    document.addEventListener("selectionchange", place);
    document.addEventListener("pointerdown", down);
    document.addEventListener("pointerup", up);
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      document.removeEventListener("selectionchange", place);
      document.removeEventListener("pointerdown", down);
      document.removeEventListener("pointerup", up);
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [editor]);
  if (!spot) return null;

  const run = () => editor.chain().focus();
  const tools = canEdit
    ? [
        { label: "Bold selection", icon: Bold, run: () => run().toggleBold().run() },
        { label: "Italicise selection", icon: Italic, run: () => run().toggleItalic().run() },
        { label: "Underline selection", icon: Underline, run: () => run().toggleUnderline().run() },
        { label: "Highlight selection", icon: Highlighter, run: () => run().toggleHighlight().run() },
      ]
    : [];
  return (
    <div role="toolbar" aria-label="Selected text" onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); }} onMouseDown={(e) => e.preventDefault()} style={{ left: spot.x, top: spot.y }} className="no-print fixed z-30 flex -translate-x-1/2 items-center gap-0.5 rounded-full bg-slate-900 p-1 text-white shadow-pop dark:ring-1 dark:ring-white/15">
      {tools.map(({ label, icon: Icon, run }) => (
        <button key={label} type="button" aria-label={label} title={label} onClick={run} className="grid size-8 place-items-center rounded-full hover:bg-white/15"><Icon className="size-4" /></button>
      ))}
      <button type="button" onClick={() => { onComment(spot.quote); setSpot(null); }} className="flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold hover:bg-white/15"><MessageSquarePlus className="size-4" /> Comment</button>
    </div>
  );
}
