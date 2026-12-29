"use client";

import { FilePlus2, FileText, FileUp, FolderOpen, Search, Trash2, UsersRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { SheetLines } from "@/components/layout/logo";
import { Button } from "@/components/ui/button";
import { api, messageOf } from "@/lib/api";
import { plural } from "@/lib/format";
import { useSession } from "@/lib/session";
import { TEMPLATES } from "@/lib/templates";
import { toast, toastError } from "@/lib/toast";
import type { DocumentSummary, View } from "@/lib/types";
import { DocumentRow } from "./document-row";

const VIEWS: Record<View, { title: string; note: string; emptyTitle: string; emptyText: string; icon: typeof FileText }> = {
  all: { title: "All documents", note: "Yours, and those shared with you", emptyTitle: "No documents yet", emptyText: "Create one above, or drop a file anywhere on this page.", icon: FileText },
  owned: { title: "Owned by me", note: "You decide who can open these", emptyTitle: "You have not created any documents", emptyText: "Create one, or drop a file anywhere on this page.", icon: FolderOpen },
  shared: { title: "Shared with me", note: "Other people own these", emptyTitle: "Nothing has been shared with you", emptyText: "When someone gives you access, their document appears here.", icon: UsersRound },
  trash: { title: "Trash", note: "Only you can see these. People you shared them with have lost access.", emptyTitle: "The trash is empty", emptyText: "Documents you delete wait here until you remove them for good.", icon: Trash2 },
};

function greeting() {
  const hour = new Date().getHours();
  return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

export function Library({ view }: { view: View }) {
  const router = useRouter();
  const user = useSession((s) => s.user);
  const fileInput = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [documents, setDocuments] = useState<DocumentSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloads, setReloads] = useState(0);
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const canAdd = view === "all" || view === "owned";
  const reload = useCallback(() => setReloads((n) => n + 1), []);

  useEffect(() => {
    const timer = setTimeout(() => setSearch(query.trim()), 250);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    let current = true;
    api.list(view, search).then(
      ({ documents }) => { if (current) { setDocuments(documents); setError(null); } },
      (e) => { if (current) setError(messageOf(e)); },
    );
    return () => { current = false; };
  }, [view, search, reloads]);

  async function openNew(make: () => Promise<{ document: { id: string }; warnings?: string[] }>) {
    if (busy) return;
    setBusy(true);
    try {
      const { document, warnings } = await make();
      if (warnings?.length) toast(`Imported, but ${warnings.join(" and ")}.`);
      router.push(`/d/${document.id}`);
    } catch (e) {
      toastError(messageOf(e));
      setBusy(false);
    }
  }

  const importFile = (file?: File) => { if (file) void openNew(() => api.importFile(file)); };
  const { title, note, emptyTitle, emptyText, icon: EmptyIcon } = VIEWS[view];

  return (
    <div
      className="relative min-h-[70vh]"
      onDragOver={(e) => { if (canAdd && e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDragging(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false); }}
      onDrop={(e) => { if (!canAdd) return; e.preventDefault(); setDragging(false); importFile(e.dataTransfer.files[0]); }}
    >
      {dragging && (
        <div className="pointer-events-none absolute -inset-2 z-20 grid place-items-center rounded-3xl border-2 border-dashed border-primary bg-primary-soft/90 text-lg font-semibold text-primary-text backdrop-blur-sm">
          Drop a .docx, .md or .txt file to import it
        </div>
      )}

      {canAdd && (
        <section className="ink-panel relative mb-8 overflow-hidden rounded-3xl p-6 md:p-8">
          <SheetLines className="absolute top-6 -right-8 hidden w-72 sm:block" />
          <div className="relative">
            <h1 className="text-3xl font-semibold tracking-[-0.03em] md:text-4xl">{greeting()}, {user?.name.split(" ")[0]}.</h1>
            <p className="mt-2 text-slate-300">Start something new, or bring in a file you already have.</p>
            <div className="mt-6 flex flex-wrap gap-2.5">
              <Button variant="light" disabled={busy} onClick={() => openNew(() => api.create({}))}><FilePlus2 /> New document</Button>
              <Button variant="outlineLight" disabled={busy} onClick={() => fileInput.current?.click()}><FileUp /> Import a file</Button>
              <input ref={fileInput} type="file" accept=".docx,.md,.txt" hidden aria-label="File to import" onChange={(e) => { importFile(e.target.files?.[0]); e.target.value = ""; }} />
            </div>
            <p className="mt-3 text-[13px] text-slate-400">Word (.docx), Markdown (.md) or plain text (.txt), up to 4 MB</p>
            <div className="mt-6 flex flex-wrap items-center gap-2 text-[13px]">
              <span className="text-slate-400">Or use a template:</span>
              {TEMPLATES.filter((t) => t.content).map((t) => (
                <button key={t.key} type="button" disabled={busy} title={t.note} onClick={() => openNew(() => api.create({ title: t.title, content: t.content }))} className="rounded-full bg-white/10 px-3 py-1.5 font-medium text-white backdrop-blur transition-colors hover:bg-white/20 focus-visible:outline-white">
                  {t.name}
                </button>
              ))}
            </div>
          </div>
        </section>
      )}

      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight">{title}</h2>
          <p className="text-subtle">{note}</p>
        </div>
        <label className="relative w-full sm:w-72">
          <span className="sr-only">Search titles and text</span>
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-subtle" />
          <input type="search" value={query} maxLength={100} onChange={(e) => setQuery(e.target.value)} placeholder="Search titles and text" className="h-10 w-full rounded-full border bg-surface pr-3 pl-10 outline-none focus:border-primary focus:ring-3 focus:ring-primary/15" />
        </label>
      </div>

      <section aria-label={title} aria-busy={!documents} className="rounded-2xl border bg-surface shadow-card">
        {error ? (
          <div className="p-10 text-center">
            <p className="mb-4 text-muted-foreground">{error}</p>
            <Button variant="secondary" onClick={reload}>Try again</Button>
          </div>
        ) : !documents ? (
          [0, 1, 2].map((i) => (
            <div key={i} className="flex animate-pulse items-center gap-4 border-b p-4 last:border-0">
              <div className="size-10 rounded-xl bg-muted" />
              <div className="flex-1 space-y-2"><div className="h-3.5 w-1/3 rounded bg-muted" /><div className="h-3 w-2/3 rounded bg-muted" /></div>
            </div>
          ))
        ) : documents.length ? (
          <ul className="divide-y">{documents.map((d) => <DocumentRow key={d.id} document={d} onChanged={reload} />)}</ul>
        ) : (
          <div className="px-6 py-14 text-center">
            <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-muted text-subtle">{search ? <Search className="size-5" /> : <EmptyIcon className="size-5" />}</span>
            <p className="mt-4 font-semibold">{search ? `Nothing matches “${search}”` : emptyTitle}</p>
            <p className="mt-1 text-subtle">{search ? "Try fewer or different words." : emptyText}</p>
          </div>
        )}
      </section>
      {!!documents?.length && <p className="mt-3 px-1 text-[13px] text-subtle">{plural(documents.length, "document")}</p>}
    </div>
  );
}
