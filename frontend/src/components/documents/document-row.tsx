"use client";

import { Ellipsis, FileText, LogOut, Pencil, RotateCcw, Share2, Trash2, UsersRound } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AvatarStack } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Menu, type MenuItem } from "@/components/ui/menu";
import { ConfirmModal, Modal } from "@/components/ui/modal";
import { RoleBadge } from "@/components/ui/role-badge";
import { api, messageOf } from "@/lib/api";
import { exactTime, timeAgo } from "@/lib/format";
import { useSession } from "@/lib/session";
import { toast, toastError } from "@/lib/toast";
import type { DocumentSummary } from "@/lib/types";
import { cn } from "@/lib/utils";
import { ShareDialog } from "./share-dialog";

function RenameModal({ document, onRename, onClose }: { document: DocumentSummary; onRename: (title: string) => void; onClose: () => void }) {
  return (
    <Modal title="Rename document" onClose={onClose}>
      <form onSubmit={(e) => { e.preventDefault(); onClose(); onRename(String(new FormData(e.currentTarget).get("title"))); }}>
        <input name="title" aria-label="Title" autoFocus defaultValue={document.title} maxLength={200} onFocus={(e) => e.target.select()} className="h-11 w-full rounded-xl border bg-surface px-3.5 outline-none focus:border-primary focus:ring-3 focus:ring-primary/15" />
        <div className="mt-6 flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit">Rename</Button>
        </div>
      </form>
    </Modal>
  );
}

export function DocumentRow({ document: doc, onChanged }: { document: DocumentSummary; onChanged: () => void }) {
  const user = useSession((s) => s.user);
  const [dialog, setDialog] = useState<"share" | "rename" | "delete" | null>(null);
  const close = () => setDialog(null);
  const owned = doc.role === "owner";
  const trashed = !!doc.deletedAt;

  async function act(work: () => Promise<unknown>, done?: () => void) {
    try {
      await work();
      done?.();
    } catch (e) {
      toastError(messageOf(e));
    }
    onChanged();
  }

  const restore = () => act(() => api.restore(doc.id), () => toast(`“${doc.title}” is back, and shared as before.`));
  const items: MenuItem[] = trashed
    ? [
        { label: "Restore", icon: RotateCcw, onSelect: restore },
        { label: "Delete for good", icon: Trash2, danger: true, onSelect: () => setDialog("delete") },
      ]
    : [
        ...(doc.role !== "viewer" ? [{ label: "Rename", icon: Pencil, onSelect: () => setDialog("rename") }] : []),
        ...(owned
          ? [
              { label: "Share", icon: Share2, onSelect: () => setDialog("share") },
              { label: "Move to trash", icon: Trash2, danger: true, onSelect: () => act(() => api.trash(doc.id), () => toast("Moved to the trash.", { label: "Undo", run: restore })) },
            ]
          : [{ label: "Leave document", icon: LogOut, danger: true, onSelect: () => act(() => api.unshare(doc.id, user!.id), () => toast(`You left “${doc.title}”.`)) }]),
      ];

  const main = (
    <>
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", owned ? "bg-primary-soft text-primary-text" : "bg-success-soft text-success")}>
        {owned ? <FileText className="size-5" /> : <UsersRound className="size-5" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{doc.title}</span>
        <span className="block truncate text-[13px] text-subtle">
          {!owned && <span className="font-medium text-muted-foreground">Shared by {doc.owner.name}{doc.excerpt && " · "}</span>}
          {doc.excerpt || (owned && (doc.importedFrom ? `Imported from ${doc.importedFrom}` : "Nothing written yet"))}
        </span>
      </span>
    </>
  );

  return (
    <li className="group flex items-center gap-3 pr-3 transition-colors first:rounded-t-2xl last:rounded-b-2xl hover:bg-muted/60">
      {trashed ? <div className="flex min-w-0 flex-1 items-center gap-4 p-4">{main}</div> : <Link href={`/d/${doc.id}`} className="flex min-w-0 flex-1 items-center gap-4 rounded-2xl p-4">{main}</Link>}
      {owned && <span className="hidden sm:block"><AvatarStack people={doc.people.map((p) => p.user)} /></span>}
      <RoleBadge role={doc.role} />
      <time dateTime={doc.updatedAt} title={exactTime(doc.updatedAt)} className="hidden w-24 text-right text-[13px] text-subtle md:block">{timeAgo(doc.updatedAt)}</time>
      <Menu label={`Options for ${doc.title}`} items={items} trigger={<Ellipsis className="size-4" />} triggerClassName="grid size-9 place-items-center rounded-full text-subtle hover:bg-border hover:text-foreground" />

      {dialog === "share" && <ShareDialog document={doc} onClose={close} onChanged={onChanged} />}
      {dialog === "rename" && <RenameModal document={doc} onClose={close} onRename={(title) => act(() => api.rename(doc.id, title))} />}
      {dialog === "delete" && (
        <ConfirmModal title="Delete for good?" text={`“${doc.title}” and its whole version history will be gone. This cannot be undone.`} confirm="Delete for good" onClose={close} onConfirm={() => act(() => api.deleteForever(doc.id), () => toast("Deleted for good."))} />
      )}
    </li>
  );
}
