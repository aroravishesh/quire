"use client";

import type { EditorState } from "@tiptap/pm/state";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import { ArrowLeft, Copy, Ellipsis, FileDown, FileUp, MessageSquare, Printer, Share2, Trash2, UsersRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { ShareDialog } from "@/components/documents/share-dialog";
import { LogoMark } from "@/components/layout/logo";
import { Notifications } from "@/components/layout/notifications";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { UserMenu } from "@/components/layout/user-menu";
import { AvatarStack } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Menu } from "@/components/ui/menu";
import { RoleBadge } from "@/components/ui/role-badge";
import { api, ApiError, messageOf } from "@/lib/api";
import { commentMeta, findQuote } from "@/lib/comment-marks";
import { Collaboration, cursorMeta, mergeChanges, RemoteCursors, replaceDocument, unsentSteps, versionOf } from "@/lib/collaboration";
import { editorExtensions } from "@/lib/editor-extensions";
import { downloadText, toMarkdown } from "@/lib/export-markdown";
import { exactTime, plural } from "@/lib/format";
import { Syncer, type SaveState } from "@/lib/syncer";
import { toast, toastError } from "@/lib/toast";
import type { CommentThread, FullDocument, Person, Status, SyncReply, Version } from "@/lib/types";
import { ActivityList } from "./activity-list";
import { CommentList } from "./comment-list";
import { HistoryList } from "./history-list";
import { NoticeBar } from "./notice-bar";
import { Outline } from "./outline";
import { SaveStatus } from "./save-status";
import { SelectionBar } from "./selection-bar";
import { SidePanel, type PanelTab } from "./side-panel";
import { StatusMenu } from "./status-menu";
import { Toolbar } from "./toolbar";

/** How often to ask for news: quickly while someone else is here, rarely when alone. */
const TOGETHER_MS = 1000;
const ALONE_MS = 5000;
const NOBODY: Person[] = [];
const UNSENT = "Some of your text is not saved yet. Sort that out first.";
const page = "print-page mx-auto min-h-[70vh] w-full max-w-[816px] rounded-3xl border bg-surface px-6 py-10 shadow-card sm:px-16 sm:py-14";

/** Unsent text is never thrown away: it becomes a private document of its own. */
async function keepCopy(title: string, content: FullDocument["content"]) {
  const { document: copy } = await api.create({ title: `My unsaved text from ${title}`.slice(0, 200), content });
  toast(`Your text was kept in “${copy.title}”.`);
}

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
      className="h-9 max-w-full min-w-0 [field-sizing:content] truncate sm:max-w-md rounded-lg border border-transparent bg-transparent px-2 text-[15px] font-semibold outline-none read-only:cursor-default not-read-only:hover:border-border not-read-only:focus:border-primary"
    />
  );
}

export function Workspace({ initial }: { initial: FullDocument }) {
  const router = useRouter();
  const [doc, setDoc] = useState(initial);
  const [saveState, setSaveState] = useState<SaveState>({ kind: "saved" });
  const [sharing, setSharing] = useState(false);
  const [panel, setPanel] = useState<PanelTab | null>(null);
  const [here, setHere] = useState(NOBODY);
  const [threads, setThreads] = useState<CommentThread[]>([]);
  const [activeThread, setActiveThread] = useState<string | null>(null);
  const [draftQuote, setDraftQuote] = useState<string | null>(null);
  const [revision, setRevision] = useState(initial.revision);
  const commentStamp = useRef("");
  const hereRef = useRef(0);
  const titleRef = useRef(initial.title);
  const [preview, setPreview] = useState<Version | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [clientId] = useState(() => crypto.randomUUID());
  const [extensions] = useState(() => [...editorExtensions, Collaboration.configure({ version: initial.revision, clientId }), RemoteCursors]);

  const canComment = doc.role !== "viewer" && !doc.deletedAt && saveState.kind !== "blocked";
  const isEditor = doc.role === "owner" || doc.role === "editor";
  const canEdit = canComment && isEditor && doc.status !== "approved";

  const syncerRef = useRef<Syncer<SyncReply> | null>(null);
  const editor = useEditor({
    extensions,
    content: initial.content,
    editable: canEdit,
    immediatelyRender: false,
    editorProps: { attributes: { class: "prose-doc min-h-[60vh]", role: "textbox", "aria-multiline": "true", "aria-label": "Document text" } },
    // Also runs for other people's changes, which leave nothing to send.
    onUpdate: ({ editor }) => { if (unsentSteps(editor.state)) syncerRef.current?.changed(); },
  });

  useEffect(() => { editor?.setEditable(canEdit, false); }, [editor, canEdit]);
  useEffect(() => {
    if (!editor) return;
    const quotes = threads.filter((t) => t.quote && !t.resolvedAt).map(({ id, quote }) => ({ id, quote }));
    editor.view.dispatch(editor.state.tr.setMeta(...commentMeta(quotes, activeThread)));
  }, [editor, threads, activeThread]);
  useEffect(() => {
    document.title = `${doc.title} · Quire`;
    titleRef.current = doc.title;
  }, [doc.title]);

  /** Shows what the server has, in place of what is on screen. */
  const show = useCallback((next: FullDocument) => {
    setDoc(next);
    setRevision(next.revision);
    if (editor && !editor.isDestroyed) replaceDocument(editor, next.content, next.revision, clientId);
    syncerRef.current?.reset();
  }, [editor, clientId]);

  // Names, roles and status, but not the text, which the editor already has.
  const refreshDetails = useCallback(async () => {
    const { document: next } = await api.get(initial.id);
    setDoc((d) => ({ ...next, content: d.content }));
  }, [initial.id]);

  const onReply = useEffectEvent((reply: SyncReply) => {
    setRevision(reply.revision);
    setHere(reply.here.length ? reply.here : NOBODY);
    if (reply.role !== doc.role || reply.title !== doc.title || reply.status !== doc.status || reply.deletedAt !== doc.deletedAt) refreshDetails().catch(() => {});
    if (reply.comments !== commentStamp.current) {
      api.comments(initial.id).then(({ comments }) => { commentStamp.current = reply.comments; setThreads(comments); }, () => {});
    }
  });

  // The link between this editor and the server, for as long as the page is open.
  useEffect(() => {
    if (!editor) return;
    /** After leaving the page, unsent changes are finished on a copy without a screen. */
    let detached: EditorState | null = null;
    const state = () => detached ?? editor.state;
    const syncer = new Syncer<SyncReply>({
      unsent: () => unsentSteps(state()),
      send: (steps) => {
        const { anchor, head } = state().selection;
        return api.sync(initial.id, { version: versionOf(state()), clientId, steps, cursor: !detached && editor.isEditable && editor.isFocused ? { anchor, head } : null });
      },
      receive: (changes) => {
        const tr = mergeChanges(state(), changes);
        if (!tr) return;
        if (detached) detached = detached.apply(tr);
        else editor.view.dispatch(tr);
      },
      reload: async () => {
        if (detached) return;
        try {
          const { document: next } = await api.get(initial.id);
          if (!detached && !unsentSteps(state())) show(next);
        } catch {
          // The next check asks again.
        }
      },
      onReply: (reply) => { if (!detached) onReply(reply); },
      onState: (next) => {
        if (!detached) setSaveState(next);
        else settle();
      },
    });
    syncerRef.current = syncer;

    const onLeave = (e: BeforeUnloadEvent) => {
      if (syncer.isClean) return;
      void syncer.flush();
      e.preventDefault();
    };
    /** After leaving the page: keep warning about closing the tab until nothing is at risk. */
    let settled = false;
    function settle() {
      if (settled || !detached || (!syncer.isClean && !syncer.isStuck)) return;
      settled = true;
      window.removeEventListener("beforeunload", onLeave);
      if (unsentSteps(detached)) keepCopy(titleRef.current, detached.doc.toJSON()).catch((e) => toastError(`Your last changes could not be kept. ${messageOf(e)}`));
    }

    let last = 0;
    const check = () => {
      if (document.visibilityState !== "visible") return;
      last = Date.now();
      void syncer.sync();
    };
    const timer = setInterval(() => { if (Date.now() - last >= (hereRef.current ? TOGETHER_MS : ALONE_MS) - 50) check(); }, TOGETHER_MS);
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "s") { e.preventDefault(); void syncer.flush(); }
    };
    check();
    window.addEventListener("focus", check);
    window.addEventListener("beforeunload", onLeave);
    window.addEventListener("keydown", onKey);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", check);
      window.removeEventListener("keydown", onKey);
      detached = editor.state;
      void syncer.flush().then(settle);
      if (syncerRef.current === syncer) syncerRef.current = null;
    };
  }, [editor, initial.id, clientId, show]);

  useEffect(() => {
    hereRef.current = here.length;
    if (editor && !editor.isDestroyed) editor.view.dispatch(editor.state.tr.setMeta(...cursorMeta(here)));
  }, [editor, here]);

  const flush = async () => (await syncerRef.current?.flush()) ?? true;

  async function attempt(work: () => Promise<void>) {
    try { await work(); } catch (e) { toastError(messageOf(e)); }
  }

  const rename = (title: string) => attempt(async () => {
    const { document: next } = await api.rename(doc.id, title);
    setDoc((d) => ({ ...d, title: next.title }));
  });
  const setStatus = (status: Status) => attempt(async () => {
    if (!(await flush())) return toastError(UNSENT);
    const { document: next } = await api.setStatus(doc.id, status);
    setDoc((d) => ({ ...next, content: d.content }));
  });
  const keepMine = (theirs: number) => attempt(async () => {
    if (!editor) return;
    // They may still be typing, so take the latest revision each time.
    for (let base = theirs, tries = 0; ; tries++) {
      try {
        await api.overwrite(doc.id, editor.getJSON(), base);
        break;
      } catch (e) {
        if (!(e instanceof ApiError) || e.code !== "REVISION_CONFLICT" || !e.details?.revision || tries === 4) throw e;
        base = e.details.revision;
      }
    }
    show((await api.get(doc.id)).document);
  });
  const useTheirs = () => attempt(async () => {
    if (editor) await keepCopy(doc.title, editor.getJSON());
    show((await api.get(doc.id)).document);
  });
  const insertFile = (file: File) => attempt(async () => {
    const { content, warnings } = await api.convertFile(file);
    editor?.chain().focus().insertContent(content.content ?? []).run();
    toast(warnings.length ? `Inserted ${file.name}, but ${warnings.join(" and ")}.` : `Inserted ${file.name}.`);
  });
  const moveToTrash = () => attempt(async () => {
    if (!(await flush())) return toastError(UNSENT);
    await api.trash(doc.id);
    router.push("/");
    toast("Moved to the trash.", { label: "Undo", run: () => void attempt(async () => { await api.restore(doc.id); router.push(`/d/${doc.id}`); }) });
  });
  const openPanel = (tab: PanelTab | null) => attempt(async () => {
    if (tab !== "history") setPreview(null);
    if (tab && tab !== "comments") await flush();
    setPanel(tab);
  });
  const commentOn = (quote: string) => { setDraftQuote(quote); setPreview(null); setPanel("comments"); };
  function showQuote({ id, quote }: CommentThread) {
    setActiveThread(id);
    const range = editor && findQuote(editor.state.doc, quote);
    if (!range) return toast("Those words have been changed since the comment was written.");
    const at = editor.view.domAtPos(range.from).node;
    (at instanceof Element ? at : at.parentElement)?.scrollIntoView({ block: "center", behavior: "smooth" });
  }
  function onTextClick(e: React.MouseEvent) {
    const id = (e.target as HTMLElement).closest<HTMLElement>("[data-comment]")?.dataset.comment;
    if (!id || !window.getSelection()?.isCollapsed) return;
    setActiveThread(id);
    setPanel("comments");
  }
  const makeCopy = () => attempt(async () => {
    if (!(await flush())) return toastError(UNSENT);
    const { document: next } = await api.copy(doc.id);
    router.push(`/d/${next.id}`);
    toast("This is your own copy. Nobody else can see it yet.");
  });
  const selectVersion = (id: string | null) => attempt(async () => setPreview(id ? (await api.version(doc.id, id)).version : null));
  const restoreVersion = (version: Version) => attempt(async () => {
    if (!(await flush())) return toastError(UNSENT);
    show((await api.restoreVersion(doc.id, version.id, editor ? versionOf(editor.state) : revision)).document);
    setPreview(null);
    toast("Restored. The version it replaced is in the history.");
  });

  const openThreads = threads.filter((t) => !t.resolvedAt).length;
  const tabs: PanelTab[] = isEditor && !doc.deletedAt ? ["comments", "activity", "history"] : ["comments"];

  const menuItems = [
    ...(canEdit ? [{ label: "Insert a file here (.docx, .md, .txt)", icon: FileUp, onSelect: () => fileInput.current?.click() }] : []),
    { label: "Download as Markdown", icon: FileDown, onSelect: () => editor && downloadText(doc.title, toMarkdown(editor.getHTML())) },
    { label: "Print or save as PDF", icon: Printer, onSelect: () => window.print() },
    { label: "Make a copy", icon: Copy, onSelect: makeCopy },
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
          {canEdit ? <SaveStatus state={saveState} onRetry={() => void flush()} /> : <span className="max-md:hidden"><RoleBadge role={doc.role} /></span>}
          <span className="shrink-0">
            <StatusMenu status={doc.status} role={canComment ? doc.role : "viewer"} onChange={setStatus} />
          </span>
        </div>
        {doc.role !== "owner" && <span className="hidden text-[13px] text-subtle lg:block">Shared by {doc.owner.name}</span>}
        {here.length > 0 && (
          <span className="hidden items-center gap-2 text-[13px] font-medium md:flex">
            <span aria-hidden className="size-[7px] rounded-full bg-dot-green" />
            <AvatarStack people={here} label="Also here:" />
            <span>{here.length === 1 ? `${here[0].name.split(" ")[0]} is here` : `${here.length} others here`}</span>
          </span>
        )}
        <button type="button" aria-label={`Comments, ${openThreads} open`} title="Comments, activity and history" aria-pressed={!!panel} onClick={() => openPanel(panel ? null : "comments")} className="flex h-9 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[13px] font-semibold text-muted-foreground hover:bg-muted hover:text-foreground aria-pressed:bg-muted aria-pressed:text-foreground">
          <MessageSquare className="size-[18px]" />{openThreads > 0 && openThreads}
        </button>
        <Button size="sm" variant={doc.role === "owner" ? "primary" : "secondary"} aria-label={doc.role === "owner" ? "Share" : "People with access"} onClick={() => setSharing(true)}>
          {doc.role === "owner" ? <Share2 /> : <UsersRound />}<span className="hidden sm:inline">{doc.role === "owner" ? "Share" : "People"}</span>
        </Button>
        <Menu label="More" items={menuItems} trigger={<Ellipsis className="size-[18px]" />} triggerClassName="grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-muted" />
        <span className="flex max-sm:hidden"><ThemeToggle /><Notifications /></span>
        <UserMenu compact />
      </header>

      {canEdit && editor && !preview && <Toolbar editor={editor} />}
      {doc.role === "viewer" && saveState.kind !== "blocked" && <NoticeBar tone="info">{doc.owner.name} shared this with you to read. Ask them if you need to edit.</NoticeBar>}
      {doc.role === "commenter" && saveState.kind !== "blocked" && <NoticeBar tone="info">You can comment here but not change the text. Select some words to comment on them.</NoticeBar>}
      {doc.status === "approved" && isEditor && !doc.deletedAt && (
        <NoticeBar tone="info" actions={doc.role === "owner" && <Button size="sm" variant="secondary" onClick={() => setStatus("draft")}>Reopen for editing</Button>}>
          This document is approved, so nobody can change it. Comments are still open.
        </NoticeBar>
      )}
      {doc.deletedAt && <NoticeBar tone="warning" actions={<Button size="sm" onClick={() => attempt(async () => show((await api.restore(doc.id)).document))}>Restore</Button>}>This document is in the trash.</NoticeBar>}
      {saveState.kind === "blocked" && <NoticeBar tone="danger">{saveState.message} Your text is still on screen, so you can copy it.</NoticeBar>}
      {saveState.kind === "error" && <NoticeBar tone="danger">{saveState.message} {saveState.retrying ? "Keep this tab open; we will keep trying." : ""}</NoticeBar>}
      {saveState.kind === "conflict" && (
        <NoticeBar
          tone="warning"
          actions={<>
            <Button size="sm" variant="secondary" onClick={useTheirs}>Use theirs</Button>
            <Button size="sm" onClick={() => keepMine(saveState.revision)}>Keep mine</Button>
          </>}
        >
          {saveState.editedBy} replaced the whole document while you were typing, so the two could not be merged. Keep yours and theirs goes to the history, or use theirs and yours becomes a separate document.
        </NoticeBar>
      )}
      {preview && (
        <NoticeBar tone="info" actions={<>
          <Button size="sm" variant="secondary" onClick={() => setPreview(null)}>Back to current</Button>
          <Button size="sm" disabled={!canEdit} onClick={() => restoreVersion(preview)}>Restore this version</Button>
        </>}>
          This is how the document looked on {exactTime(preview.editedAt)}.
        </NoticeBar>
      )}

      <div className="relative flex min-h-0 flex-1">
        <main className="min-w-0 flex-1 overflow-y-auto px-3 py-6 sm:px-6">
          {preview && <div className={page}><VersionPreview key={preview.id} version={preview} /></div>}
          <div hidden={!!preview} className={preview ? undefined : "mx-auto flex max-w-[1056px] justify-center gap-6"}>
            {editor && <Outline editor={editor} />}
            <div className={page} onClick={onTextClick}><EditorContent editor={editor} /></div>
          </div>
          <p className="no-print mx-auto mt-3 max-w-[816px] px-1 text-center text-[13px] text-subtle">
            {editor && !preview && <WordCount editor={editor} />}{doc.importedFrom && !preview && ` · Imported from ${doc.importedFrom}`}
          </p>
        </main>
        {panel && tabs.includes(panel) && (
          <SidePanel tab={panel} tabs={tabs} onTab={openPanel} onClose={() => openPanel(null)}>
            {panel === "comments" && <CommentList documentId={doc.id} role={canComment ? doc.role : "viewer"} threads={threads} active={activeThread} draftQuote={draftQuote} onThreads={setThreads} onActive={showQuote} onDraftDone={() => setDraftQuote(null)} />}
            {panel === "activity" && <ActivityList documentId={doc.id} />}
            {panel === "history" && <HistoryList key={Math.floor(revision / 20)} documentId={doc.id} selected={preview?.id ?? null} onSelect={selectVersion} />}
          </SidePanel>
        )}
      </div>

      {editor && canComment && !preview && <SelectionBar editor={editor} canEdit={canEdit} onComment={commentOn} />}
      <input ref={fileInput} type="file" accept=".docx,.md,.txt" hidden aria-label="File to insert" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) void insertFile(file); }} />
      {sharing && <ShareDialog document={doc} onClose={() => setSharing(false)} onChanged={() => attempt(refreshDetails)} />}
    </div>
  );
}
