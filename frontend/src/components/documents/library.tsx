"use client";

import { FilePlus2, FileText, FileUp, FolderOpen, Search, Star, Trash2, UsersRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { PaperCanvas } from "@/components/scene/paper-canvas";
import { Button } from "@/components/ui/button";
import { api, ApiError, messageOf, type Sort } from "@/lib/api";
import { plural } from "@/lib/format";
import { useSession } from "@/lib/session";
import { TEMPLATES } from "@/lib/templates";
import { toast, toastError } from "@/lib/toast";
import type { DocumentSummary, Overview, View } from "@/lib/types";
import { DocumentRow } from "./document-row";

const VIEWS: Record<View, { title: string; note: string; emptyTitle: string; emptyText: string; icon: typeof FileText }> = {
  all: { title: "All documents", note: "Yours, and those shared with you", emptyTitle: "No documents yet", emptyText: "Create one above, or drop a file anywhere on this page.", icon: FileText },
  owned: { title: "Owned by me", note: "You decide who can open these", emptyTitle: "You have not created any documents", emptyText: "Create one, or drop a file anywhere on this page.", icon: FolderOpen },
  shared: { title: "Shared with me", note: "Other people own these", emptyTitle: "Nothing has been shared with you", emptyText: "When someone gives you access, their document appears here.", icon: UsersRound },
  starred: { title: "Starred", note: "The ones you come back to", emptyTitle: "Nothing starred yet", emptyText: "Press the star beside a document to keep it here. Only you see your stars.", icon: Star },
  trash: { title: "Trash", note: "Only you can see these. People you shared them with have lost access.", emptyTitle: "The trash is empty", emptyText: "Documents you delete wait here until you remove them for good.", icon: Trash2 },
};

const SORTS: Record<Sort, string> = { recent: "Last changed", title: "Name" };

/** Four numbers on a white card, each opening the documents behind it. */
function Numbers({ data }: { data: Overview | null }) {
  const cells = [
    { label: "Owned by you", value: data?.owned, dot: "bg-dot-blue", href: "/mine" },
    { label: "Shared with you", value: data?.shared, dot: "bg-dot-green", href: "/shared" },
    { label: "Starred", value: data?.starred, dot: "bg-dot-amber", href: "/starred" },
    { label: "Open comments", value: data?.openComments, dot: "bg-dot-plum" },
  ];
  return (
    <dl className="relative mt-8 grid grid-cols-2 gap-px overflow-hidden rounded-2xl bg-border text-foreground sm:grid-cols-4">
      {cells.map(({ label, value, dot, href }) => (
        <div key={label} className="relative flex flex-col-reverse bg-surface px-4 py-3.5 transition-colors has-[a:hover]:bg-muted md:px-5">
          <dt className="mt-0.5 flex items-center gap-2 text-[13px] font-medium"><span aria-hidden className={`size-[7px] rounded-full ${dot}`} />{href ? <Link href={href} className="after:absolute after:inset-0">{label}</Link> : label}</dt>
          <dd className="text-2xl font-bold tracking-tight tabular-nums">{value ?? "–"}</dd>
        </div>
      ))}
    </dl>
  );
}

function greeting() {
  const hour = new Date().getHours();
  return hour < 12 ? "Good morning" : hour < 18 ? "Good afternoon" : "Good evening";
}

export function Library({ view }: { view: View }) {
  const router = useRouter();
  const { user, setUser } = useSession();
  const fileInput = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [documents, setDocuments] = useState<DocumentSummary[] | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [more, setMore] = useState(false);
  const [pages, setPages] = useState(1);
  const [sort, setSort] = useState<Sort>("recent");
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
    api.list(view, search, { sort }).then(
      ({ documents, more }) => { if (current) { setDocuments(documents); setMore(more); setPages(1); setError(null); } },
      (e) => {
        if (!current) return;
        if (e instanceof ApiError && e.status === 401) setUser(null);
        else setError(messageOf(e));
      },
    );
    return () => { current = false; };
  }, [view, search, sort, reloads, setUser]);

  useEffect(() => {
    if (!canAdd) return;
    let current = true;
    api.overview().then((r) => { if (current) setOverview(r); }, () => {});
    return () => { current = false; };
  }, [canAdd, reloads]);

  async function showMore() {
    try {
      const next = await api.list(view, search, { sort, page: pages });
      // A document that changed meanwhile can move to another page; show it once.
      setDocuments((shown) => [...(shown ?? []), ...next.documents.filter((d) => !shown?.some((s) => s.id === d.id))]);
      setMore(next.more);
      setPages(pages + 1);
    } catch (e) {
      toastError(messageOf(e));
    }
  }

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
        <section className="ink-panel relative mb-8 overflow-hidden rounded-3xl p-5 md:p-8">
          <PaperCanvas className="absolute inset-y-0 right-0 hidden w-[48%] [mask-image:linear-gradient(to_right,transparent,#000_18%)] md:block" lift={0.85} />
          <div className="relative">
            <h1 className="text-3xl font-semibold tracking-[-0.035em] md:text-5xl">{greeting()}, {user?.name.split(" ")[0]}.</h1>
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
          <Numbers data={overview} />
        </section>
      )}

      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight">{title}</h2>
          <p className="text-subtle">{note}</p>
        </div>
        <div className="flex w-full gap-2 sm:w-auto">
        <select aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="h-10 rounded-full border bg-surface px-3 font-medium outline-none focus:border-primary">
          {Object.entries(SORTS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
        <label className="relative min-w-0 flex-1 sm:w-64">
          <span className="sr-only">Search titles and text</span>
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-subtle" />
          <input type="search" value={query} maxLength={100} onChange={(e) => setQuery(e.target.value)} placeholder="Search titles and text" className="h-10 w-full rounded-full border bg-surface pr-3 pl-10 outline-none focus:border-primary focus:ring-3 focus:ring-primary/15" />
        </label>
        </div>
      </div>

      <section aria-label={title} aria-busy={!documents} className="rounded-3xl border bg-surface shadow-card">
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
      {!!documents?.length && (
        <div className="mt-4 flex items-center justify-between px-1 text-[13px] text-subtle">
          {more ? `Showing the first ${documents.length}` : plural(documents.length, "document")}
          {more && <Button size="sm" variant="secondary" onClick={showMore}>Show more</Button>}
        </div>
      )}
    </div>
  );
}
