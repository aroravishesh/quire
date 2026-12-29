"use client";

import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import { ArrowLeft, Ellipsis, FileDown, FileUp, History, Printer, Share2, Trash2, UsersRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ShareDialog } from "@/components/documents/share-dialog";
import { LogoMark } from "@/components/layout/logo";
import { UserMenu } from "@/components/layout/user-menu";
import { AvatarStack } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Menu } from "@/components/ui/menu";
import { RoleBadge } from "@/components/ui/role-badge";
import { api, ApiError, messageOf } from "@/lib/api";
import { Autosaver, type SaveState } from "@/lib/autosaver";
import { editorExtensions } from "@/lib/editor-extensions";
import { downloadText, toMarkdown } from "@/lib/export-markdown";
import { exactTime, plural } from "@/lib/format";
import { toast, toastError } from "@/lib/toast";
import type { FullDocument, Version } from "@/lib/types";
import { HistoryPanel } from "./history-panel";
import { NoticeBar } from "./notice-bar";
import { SaveStatus } from "./save-status";
import { Toolbar } from "./toolbar";

const CHECK_EVERY_MS = 8000;
const page = "print-page mx-auto min-h-[70vh] w-full max-w-[816px] rounded-2xl border bg-surface px-6 py-10 shadow-card sm:px-16 sm:py-14";

function VersionPreview({ version }: { version: Version }) {
  const editor = useEditor({
    extensions: editorExtensions,
    content: version.content,
    editable: false,
    immediatelyRender: false,
    editorProps: { attributes: { class: "prose-doc", "aria-label": "Earlier version" } },
  });
  return <EditorContent editor={editor} />;
}

function WordCount({ editor }: { editor: Editor }) {
  const words = useEditorState({
    editor,
    selector: ({ editor: e }) => e.state.doc.textBetween(0, e.state.doc.content.size, " ", " ").split(/\s+/).filter(Boolean).length,
  });
  return plural(words, "word");
}

function TitleInput({ title, readOnly, onRename }: { title: string; readOnly: boolean; onRename: (title: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  function commit() {
    if (draft !== null && draft.trim() !== title) onRename(draft);
    setDraft(null);
  }
  return (
    <input
      aria-label="Document title"
      value={draft ?? title}
      readOnly={readOnly}
      maxLength={200}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") setDraft(null);
      }}
      className="h-9 max-w-full min-w-24 [field-sizing:content] truncate sm:max-w-md rounded-lg border border-transparent bg-transparent px-2 text-[15px] font-semibold outline-none read-only:cursor-default not-read-only:hover:border-border not-read-only:focus:border-primary"
    />
  );
}

export function Workspace({ initial }: { initial: FullDocument }) {
  const router = useRouter();
  const [doc, setDoc] = useState(initial);
  const [saveState, setSaveState] = useState<SaveState>({ kind: "saved" });
  const [sharing, setSharing] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [preview, setPreview] = useState<Version | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [saver] = useState(() => new Autosaver({
    revision: initial.revision,
    save: (content: FullDocument["content"], base, overwrite) => api.save(initial.id, content, base, overwrite),
    onState: setSaveState,
  }));

  const canEdit = doc.role !== "viewer" && !doc.deletedAt && saveState.kind !== "blocked";

  const editor = useEditor({
    extensions: editorExtensions,
    content: initial.content,
    editable: canEdit,
    immediatelyRender: false,
    editorProps: { attributes: { class: "prose-doc min-h-[60vh]", role: "textbox", "aria-multiline": "true", "aria-label": "Document text" } },
    onUpdate: ({ editor }) => {
      // The node is immutable, so this is exactly what was on screen, turned into JSON only if it is sent.
      const snapshot = editor.state.doc;
      saver.change(() => snapshot.toJSON());
    },
  });

  useEffect(() => { editor?.setEditable(canEdit, false); }, [editor, canEdit]);
  useEffect(() => { document.title = `${doc.title} · Quire`; }, [doc.title]);

  /** Shows what the server has. Not used while there are changes it does not have, unless the person asked. */
  const show = useCallback((next: FullDocument) => {
    setDoc(next);
    if (next.revision !== saver.revision || !saver.isClean) editor?.commands.setContent(next.content, { emitUpdate: false });
    saver.accept(next.revision);
  }, [editor, saver]);

  // Leaving: send what is waiting, and warn if closing the tab would lose it.
  useEffect(() => {
    const onLeave = (e: BeforeUnloadEvent) => {
      if (saver.isClean) return;
      void saver.flush();
      e.preventDefault();
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "s") { e.preventDefault(); void saver.flush(); }
    };
    window.addEventListener("beforeunload", onLeave);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("beforeunload", onLeave);
      window.removeEventListener("keydown", onKey);
      void saver.flush();
    };
  }, [saver]);

  // Notice other people's saves, renames and access changes.
  useEffect(() => {
    let current = true;
    async function check() {
      if (document.visibilityState !== "visible" || !saver.isClean) return;
      try {
        const status = await api.status(initial.id);
        const same = status.revision === saver.revision && status.role === doc.role && status.title === doc.title && status.deletedAt === doc.deletedAt;
        if (!current || same || !saver.isClean) return;
        const { document: next } = await api.get(initial.id);
        // Typing may have started while we were asking. If so, the next save sorts it out.
        if (!current || !saver.isClean) return;
        const newText = next.revision > saver.revision;
        show(next);
        if (newText && next.lastEditedBy) toast(`Updated with ${next.lastEditedBy.name}'s changes.`);
      } catch (e) {
        if (current && e instanceof ApiError && e.status === 404) setSaveState({ kind: "blocked", message: "You no longer have access to this document." });
      }
    }
    const timer = setInterval(check, CHECK_EVERY_MS);
    window.addEventListener("focus", check);
    return () => { current = false; clearInterval(timer); window.removeEventListener("focus", check); };
  }, [initial.id, doc.role, doc.title, doc.deletedAt, saver, show]);

  async function attempt(work: () => Promise<void>) {
    try { await work(); } catch (e) { toastError(messageOf(e)); }
  }

  const refreshDetails = () => attempt(async () => {
    const { document: next } = await api.get(doc.id);
    setDoc((d) => ({ ...d, people: next.people, title: next.title }));
  });
  const rename = (title: string) => attempt(async () => {
    const { document: next } = await api.rename(doc.id, title);
    setDoc((d) => ({ ...d, title: next.title }));
  });
  const loadTheirs = () => attempt(async () => show((await api.get(doc.id)).document));
  const insertFile = (file: File) => attempt(async () => {
    const { content, warnings } = await api.convertFile(file);
    editor?.chain().focus().insertContent(content.content ?? []).run();
    toast(warnings.length ? `Inserted ${file.name}, but ${warnings.join(" and ")}.` : `Inserted ${file.name}.`);
  });
  const moveToTrash = () => attempt(async () => {
    await saver.flush();
    await api.trash(doc.id);
    router.push("/");
    toast("Moved to the trash.", { label: "Undo", run: () => void attempt(async () => { await api.restore(doc.id); router.push(`/d/${doc.id}`); }) });
  });
  const openHistory = () => attempt(async () => {
    await saver.flush();
    setHistoryOpen(true);
  });
  const closeHistory = () => { setHistoryOpen(false); setPreview(null); };
  const selectVersion = (id: string | null) => attempt(async () => setPreview(id ? (await api.version(doc.id, id)).version : null));
  const restoreVersion = (version: Version) => attempt(async () => {
    await saver.flush();
    show((await api.restoreVersion(doc.id, version.id, saver.revision)).document);
    setPreview(null);
    toast("Restored. The version it replaced is in the history.");
  });

  const menuItems = [
    ...(canEdit ? [{ label: "Insert a file here (.docx, .md, .txt)", icon: FileUp, onSelect: () => fileInput.current?.click() }] : []),
    { label: "Download as Markdown", icon: FileDown, onSelect: () => editor && downloadText(doc.title, toMarkdown(editor.getHTML())) },
    { label: "Print or save as PDF", icon: Printer, onSelect: () => window.print() },
    ...(canEdit ? [{ label: "Version history", icon: History, onSelect: openHistory }] : []),
    ...(doc.role === "owner" && !doc.deletedAt ? [{ label: "Move to trash", icon: Trash2, danger: true, onSelect: moveToTrash }] : []),
  ];

  return (
    <div className="print-page flex h-dvh flex-col">
      <header className="no-print flex h-14 shrink-0 items-center gap-1.5 border-b bg-surface px-3 sm:gap-3">
        <Link href="/" aria-label="Back to your documents" title="Back to your documents" className="flex items-center gap-1 rounded-full p-1.5 text-subtle hover:bg-muted hover:text-foreground">
          <ArrowLeft className="size-4" /><LogoMark className="size-7" />
        </Link>
        <div className="flex min-w-0 flex-1 items-center gap-2 sm:gap-3">
          <div className="min-w-0"><TitleInput title={doc.title} readOnly={!canEdit} onRename={rename} /></div>
          {canEdit ? <SaveStatus state={saveState} onRetry={() => void saver.flush()} /> : <RoleBadge role={doc.role} />}
        </div>
        {doc.role !== "owner" && <span className="hidden text-[13px] text-subtle lg:block">Shared by {doc.owner.name}</span>}
        <span className="hidden md:block"><AvatarStack people={doc.people.map((p) => p.user)} /></span>
        <Button size="sm" variant={doc.role === "owner" ? "primary" : "secondary"} aria-label={doc.role === "owner" ? "Share" : "People with access"} onClick={() => setSharing(true)}>
          {doc.role === "owner" ? <Share2 /> : <UsersRound />}<span className="hidden sm:inline">{doc.role === "owner" ? "Share" : "People"}</span>
        </Button>
        <Menu label="More" items={menuItems} trigger={<Ellipsis className="size-[18px]" />} triggerClassName="grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-muted" />
        <UserMenu compact />
      </header>

      {canEdit && editor && !preview && <Toolbar editor={editor} />}
      {doc.role === "viewer" && saveState.kind !== "blocked" && <NoticeBar tone="info">{doc.owner.name} shared this with you to read. Ask them if you need to edit.</NoticeBar>}
      {doc.deletedAt && <NoticeBar tone="warning" actions={<Button size="sm" onClick={() => attempt(async () => show((await api.restore(doc.id)).document))}>Restore</Button>}>This document is in the trash.</NoticeBar>}
      {saveState.kind === "blocked" && <NoticeBar tone="danger">{saveState.message} Your text is still on screen, so you can copy it.</NoticeBar>}
      {saveState.kind === "error" && <NoticeBar tone="danger">{saveState.message} {saveState.retrying ? "Keep this tab open; we will keep trying." : ""}</NoticeBar>}
      {saveState.kind === "conflict" && (
        <NoticeBar
          tone="warning"
          actions={<>
            <Button size="sm" variant="secondary" onClick={loadTheirs}>Use theirs</Button>
            <Button size="sm" onClick={() => void saver.keepMine()}>Keep mine</Button>
          </>}
        >
          {saveState.editedBy} saved a newer version while you were typing. Keeping yours moves theirs to the version history.
        </NoticeBar>
      )}
      {preview && (
        <NoticeBar tone="info" actions={<>
          <Button size="sm" variant="secondary" onClick={() => setPreview(null)}>Back to current</Button>
          <Button size="sm" onClick={() => restoreVersion(preview)}>Restore this version</Button>
        </>}>
          This is how the document looked on {exactTime(preview.editedAt)}.
        </NoticeBar>
      )}

      <div className="relative flex min-h-0 flex-1">
        <main className="min-w-0 flex-1 overflow-y-auto px-3 py-6 sm:px-6">
          {preview && <div className={page}><VersionPreview key={preview.id} version={preview} /></div>}
          <div className={page} hidden={!!preview}><EditorContent editor={editor} /></div>
          <p className="no-print mx-auto mt-3 max-w-[816px] px-1 text-[13px] text-subtle">
            {editor && <WordCount editor={editor} />}{doc.importedFrom && ` · Imported from ${doc.importedFrom}`}
          </p>
        </main>
        {historyOpen && <HistoryPanel key={saver.revision} documentId={doc.id} selected={preview?.id ?? null} onSelect={selectVersion} onClose={closeHistory} />}
      </div>

      <input ref={fileInput} type="file" accept=".docx,.md,.txt" hidden aria-label="File to insert" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void insertFile(file); }} />
      {sharing && <ShareDialog document={doc} onClose={() => setSharing(false)} onChanged={refreshDetails} />}
    </div>
  );
}
