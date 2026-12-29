"use client";

import { useEditorState, type Editor } from "@tiptap/react";
import { AlignCenter, AlignLeft, AlignRight, Bold, Code, Columns3, Highlighter, Italic, Link as LinkIcon, List, ListChecks, ListOrdered, Minus, Quote, Redo2, RemoveFormatting, Rows3, Strikethrough, Table, Trash2, Underline, Undo2, type LucideIcon } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { normaliseLink } from "@/lib/editor-extensions";
import { cn } from "@/lib/utils";

const isMac = typeof navigator !== "undefined" && /Mac/.test(navigator.platform);
const keys = (combo: string) => combo.replace("Mod", isMac ? "⌘" : "Ctrl").replace("Shift", isMac ? "⇧" : "Shift");

function Tool({ icon: Icon, label, shortcut, active, disabled, onClick }: { icon: LucideIcon; label: string; shortcut?: string; active?: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      title={shortcut ? `${label} (${keys(shortcut)})` : label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      // Keeps the text selection, and the keyboard on a phone, while pressing.
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn("grid size-9 shrink-0 place-items-center rounded-lg transition-colors disabled:opacity-35", active ? "bg-primary-soft text-primary-text" : "text-muted-foreground hover:bg-muted hover:text-foreground")}
    >
      <Icon className="size-[17px]" />
    </button>
  );
}

const TextTool = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={onClick} className="h-9 shrink-0 rounded-lg px-2 text-[13px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground">{label}</button>
);

const Divider = () => <span aria-hidden className="mx-1 h-5 w-px shrink-0 bg-border" />;

function LinkModal({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const current: string = editor.getAttributes("link").href ?? "";
  const [error, setError] = useState(false);

  function submit(input: string) {
    const href = normaliseLink(input);
    if (!href) return setError(true);
    onClose();
    const chain = editor.chain().focus().extendMarkRange("link");
    if (editor.state.selection.empty && !current) chain.insertContent({ type: "text", text: input.trim(), marks: [{ type: "link", attrs: { href } }] }).run();
    else chain.setLink({ href }).run();
  }

  return (
    <Modal title={current ? "Edit link" : "Add a link"} onClose={onClose}>
      <form noValidate onSubmit={(e) => { e.preventDefault(); submit(String(new FormData(e.currentTarget).get("href"))); }}>
        <input name="href" autoFocus defaultValue={current} placeholder="example.com or name@example.com" aria-label="Address" aria-invalid={error} onChange={() => setError(false)} className="h-11 w-full rounded-xl border bg-surface px-3.5 outline-none focus:border-primary focus:ring-3 focus:ring-primary/15" />
        {error && <p role="alert" className="mt-2 font-medium text-danger">Enter a web or email address.</p>}
        <div className="mt-6 flex justify-end gap-2">
          {current && <Button variant="secondary" onClick={() => { onClose(); editor.chain().focus().extendMarkRange("link").unsetLink().run(); }}>Remove link</Button>}
          <Button type="submit">{current ? "Save" : "Add link"}</Button>
        </div>
      </form>
    </Modal>
  );
}

export function Toolbar({ editor }: { editor: Editor }) {
  const [linking, setLinking] = useState(false);
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      block: [1, 2, 3].find((level) => e.isActive("heading", { level })) ?? 0,
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      underline: e.isActive("underline"),
      strike: e.isActive("strike"),
      code: e.isActive("code"),
      link: e.isActive("link"),
      bullets: e.isActive("bulletList"),
      numbers: e.isActive("orderedList"),
      tasks: e.isActive("taskList"),
      highlight: e.isActive("highlight"),
      align: (["center", "right"] as const).find((a) => e.isActive({ textAlign: a })) ?? "left",
      table: e.isActive("table"),
      quote: e.isActive("blockquote"),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });
  const run = () => editor.chain().focus();

  return (
    <div role="toolbar" aria-label="Formatting" className="no-print flex items-center gap-0.5 overflow-x-auto border-b bg-surface px-3 py-1.5 [scrollbar-width:none] lg:justify-center">
      <Tool icon={Undo2} label="Undo" shortcut="Mod+Z" disabled={!s.canUndo} onClick={() => run().undo().run()} />
      <Tool icon={Redo2} label="Redo" shortcut="Mod+Shift+Z" disabled={!s.canRedo} onClick={() => run().redo().run()} />
      <Divider />
      <select
        aria-label="Text style"
        value={s.block}
        onChange={(e) => {
          const level = Number(e.target.value);
          if (level) run().setHeading({ level: level as 1 | 2 | 3 }).run();
          else run().setParagraph().run();
        }}
        className="h-9 shrink-0 rounded-lg bg-surface px-2 font-medium hover:bg-muted"
      >
        <option value={0}>Normal text</option>
        <option value={1}>Heading 1</option>
        <option value={2}>Heading 2</option>
        <option value={3}>Heading 3</option>
      </select>
      <Divider />
      <Tool icon={Bold} label="Bold" shortcut="Mod+B" active={s.bold} onClick={() => run().toggleBold().run()} />
      <Tool icon={Italic} label="Italic" shortcut="Mod+I" active={s.italic} onClick={() => run().toggleItalic().run()} />
      <Tool icon={Underline} label="Underline" shortcut="Mod+U" active={s.underline} onClick={() => run().toggleUnderline().run()} />
      <Tool icon={Strikethrough} label="Strikethrough" shortcut="Mod+Shift+S" active={s.strike} onClick={() => run().toggleStrike().run()} />
      <Tool icon={Highlighter} label="Highlight" shortcut="Mod+Shift+H" active={s.highlight} onClick={() => run().toggleHighlight().run()} />
      <Tool icon={Code} label="Code" shortcut="Mod+E" active={s.code} onClick={() => run().toggleCode().run()} />
      <Tool icon={LinkIcon} label="Link" active={s.link} onClick={() => setLinking(true)} />
      <Divider />
      <Tool icon={List} label="Bulleted list" shortcut="Mod+Shift+8" active={s.bullets} onClick={() => run().toggleBulletList().run()} />
      <Tool icon={ListOrdered} label="Numbered list" shortcut="Mod+Shift+7" active={s.numbers} onClick={() => run().toggleOrderedList().run()} />
      <Tool icon={ListChecks} label="Checklist" shortcut="Mod+Shift+9" active={s.tasks} onClick={() => run().toggleTaskList().run()} />
      <Tool icon={Quote} label="Quote" shortcut="Mod+Shift+B" active={s.quote} onClick={() => run().toggleBlockquote().run()} />
      {s.table ? (
        <>
          <Divider />
          <Tool icon={Rows3} label="Add a row below" onClick={() => run().addRowAfter().run()} />
          <Tool icon={Columns3} label="Add a column to the right" onClick={() => run().addColumnAfter().run()} />
          <TextTool label="Delete row" onClick={() => run().deleteRow().run()} />
          <TextTool label="Delete column" onClick={() => run().deleteColumn().run()} />
          <Tool icon={Trash2} label="Delete table" onClick={() => run().deleteTable().run()} />
          <Divider />
        </>
      ) : (
        <Tool icon={Table} label="Table" onClick={() => run().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()} />
      )}
      <Tool icon={Minus} label="Divider line" onClick={() => run().setHorizontalRule().run()} />
      <Divider />
      <Tool icon={AlignLeft} label="Align left" active={s.align === "left"} onClick={() => run().unsetTextAlign().run()} />
      <Tool icon={AlignCenter} label="Align centre" active={s.align === "center"} onClick={() => run().setTextAlign("center").run()} />
      <Tool icon={AlignRight} label="Align right" active={s.align === "right"} onClick={() => run().setTextAlign("right").run()} />
      <Divider />
      <Tool icon={RemoveFormatting} label="Clear formatting" onClick={() => run().unsetAllMarks().clearNodes().run()} />
      {linking && <LinkModal editor={editor} onClose={() => setLinking(false)} />}
    </div>
  );
}
