"use client";

import { Check, RotateCcw, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { api, messageOf } from "@/lib/api";
import { exactTime, timeAgo } from "@/lib/format";
import { useSession } from "@/lib/session";
import type { CommentEntry, CommentThread, Role } from "@/lib/types";
import { cn } from "@/lib/utils";

function Composer({ label, submit, autoFocus, onSend, onCancel }: { label: string; submit: string; autoFocus?: boolean; onSend: (text: string) => Promise<boolean>; onCancel?: () => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  async function send() {
    if (!text.trim() || busy) return;
    setBusy(true);
    if (await onSend(text.trim())) setText("");
    setBusy(false);
  }
  return (
    <form onSubmit={(e) => { e.preventDefault(); void send(); }}>
      <textarea
        aria-label={label}
        placeholder={label}
        autoFocus={autoFocus}
        value={text}
        maxLength={2000}
        rows={2}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void send(); } }}
        className="block max-h-48 w-full resize-none rounded-xl border bg-surface px-3 py-2 [field-sizing:content] outline-none focus:border-primary focus:ring-3 focus:ring-primary/15"
      />
      {(text || onCancel) && (
        <div className="mt-2 flex justify-end gap-2">
          {onCancel && <Button size="sm" variant="ghost" onClick={onCancel}>Cancel</Button>}
          <Button type="submit" size="sm" disabled={busy || !text.trim()}>{submit}</Button>
        </div>
      )}
    </form>
  );
}

/** One comment or reply. `onDelete` is left out for people who may not delete it. */
function Entry({ entry, onDelete }: { entry: CommentEntry; onDelete?: () => void }) {
  return (
    <div className="group/entry flex gap-2.5">
      {entry.author && <Avatar person={entry.author} className="size-7 text-[10px]" />}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="truncate font-semibold">{entry.author?.name ?? "Someone"}</span>
          <time dateTime={entry.at} title={exactTime(entry.at)} className="flex-1 text-xs whitespace-nowrap text-subtle">{timeAgo(entry.at)}</time>
          {onDelete && (
            <button type="button" aria-label="Delete comment" title="Delete" onClick={onDelete} className="rounded-md p-1 text-subtle opacity-0 group-hover/entry:opacity-100 hover:text-danger focus-visible:opacity-100 pointer-coarse:opacity-100"><Trash2 className="size-3.5" /></button>
          )}
        </div>
        <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{entry.body}</p>
      </div>
    </div>
  );
}

type Props = {
  documentId: string;
  role: Role;
  threads: CommentThread[];
  active: string | null;
  /** The words a new comment will be about; null when no comment is being written about a selection. */
  draftQuote: string | null;
  onThreads: (threads: CommentThread[]) => void;
  onActive: (thread: CommentThread) => void;
  onDraftDone: () => void;
};

export function CommentList({ documentId, role, threads, active, draftQuote, onThreads, onActive, onDraftDone }: Props) {
  const me = useSession((s) => s.user);
  const [showResolved, setShowResolved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const activeRef = useRef<HTMLLIElement>(null);
  const canComment = role !== "viewer";
  const resolved = threads.filter((t) => t.resolvedAt).length;
  const shown = threads.filter((t) => !!t.resolvedAt === showResolved);

  useEffect(() => { activeRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, [active]);

  async function act(work: () => Promise<{ comments: CommentThread[] }>) {
    try {
      onThreads((await work()).comments);
      setError(null);
      return true;
    } catch (e) {
      setError(messageOf(e));
      return false;
    }
  }

  const deleter = (entry: CommentEntry) =>
    canComment && (entry.author?.id === me?.id || role === "owner") ? () => void act(() => api.deleteComment(documentId, entry.id)) : undefined;

  return (
    <>
      {canComment && (
        <div className="border-b p-4">
          {draftQuote && <p className="mb-2 line-clamp-2 border-l-2 border-dot-amber pl-2.5 text-[13px] text-muted-foreground">{draftQuote}</p>}
          <Composer
            key={draftQuote ?? "general"}
            label={draftQuote ? "Comment on the selected text" : "Comment on the document"}
            submit="Comment"
            autoFocus={!!draftQuote}
            onCancel={draftQuote ? onDraftDone : undefined}
            onSend={async (body) => {
              const sent = await act(() => api.comment(documentId, { body, quote: draftQuote ?? undefined }));
              if (sent) { setShowResolved(false); onDraftDone(); }
              return sent;
            }}
          />
        </div>
      )}
      {error && <p role="alert" className="mx-4 mt-4 rounded-xl bg-danger-soft px-3.5 py-2.5 font-medium text-danger">{error}</p>}
      {resolved > 0 && (
        <button type="button" aria-pressed={showResolved} onClick={() => setShowResolved(!showResolved)} className="mx-4 mt-3 self-start rounded-full px-2 py-1 text-[13px] font-medium text-primary-text hover:bg-muted">
          {showResolved ? "Back to open comments" : `Show resolved (${resolved})`}
        </button>
      )}
      <ul className="space-y-3 p-4">
        {shown.map((thread) => (
          <li key={thread.id} ref={thread.id === active ? activeRef : undefined} className={cn("space-y-3 rounded-2xl border p-3.5 transition-shadow", thread.id === active && "border-border-strong shadow-card")}>
            {thread.quote && (
              <button type="button" onClick={() => onActive(thread)} title="Show in the document" className="line-clamp-2 w-full border-l-2 border-dot-amber pl-2.5 text-left text-[13px] text-muted-foreground hover:text-foreground">{thread.quote}</button>
            )}
            <Entry entry={thread} onDelete={deleter(thread)} />
            {thread.replies.map((reply) => <Entry key={reply.id} entry={reply} onDelete={deleter(reply)} />)}
            {canComment && !thread.resolvedAt && <Composer label="Reply" submit="Reply" onSend={(body) => act(() => api.comment(documentId, { body, parent: thread.id }))} />}
            {thread.resolvedAt && <p className="text-[13px] text-subtle">Resolved by {thread.resolvedBy?.name ?? "someone"} {timeAgo(thread.resolvedAt)}</p>}
            {canComment && (
              <Button size="sm" variant="secondary" onClick={() => act(() => api.resolve(documentId, thread.id, !thread.resolvedAt))}>
                {thread.resolvedAt ? <><RotateCcw /> Reopen</> : <><Check /> Resolve</>}
              </Button>
            )}
          </li>
        ))}
        {!shown.length && <li className="py-6 text-center text-subtle">{showResolved ? "Nothing resolved." : canComment ? "No open comments. Select some words to comment on them." : "No open comments."}</li>}
      </ul>
    </>
  );
}
