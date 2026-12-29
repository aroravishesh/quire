"use client";

import { CornerDownLeft, FilePlus2, FileText, Moon, Search, Star, Trash2, UsersRound, type LucideIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { create } from "zustand";
import { ROLE_LOOK } from "@/components/ui/role-badge";
import { api, messageOf } from "@/lib/api";
import { toggleTheme } from "@/lib/theme";
import { toastError } from "@/lib/toast";
import type { DocumentSummary } from "@/lib/types";
import { cn } from "@/lib/utils";

const useQuickSearch = create<{ open: boolean; setOpen: (open: boolean) => void }>((set) => ({ open: false, setOpen: (open) => set({ open }) }));
export const openQuickSearch = () => useQuickSearch.getState().setOpen(true);

type Entry = { key: string; label: string; note?: string; dot?: string; icon: LucideIcon; run: () => void };

function Palette({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<{ for: string; documents: DocumentSummary[] }>({ for: "", documents: [] });
  // Results for an earlier search must not be what Enter opens.
  const documents = results.for === query.trim() ? results.documents : [];
  const [at, setAt] = useState(0);

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);
  useEffect(() => {
    let current = true;
    const timer = setTimeout(() => api.list("all", query.trim()).then((r) => { if (current) { setResults({ for: query.trim(), documents: r.documents.slice(0, 7) }); setAt(0); } }, () => {}), query ? 150 : 0);
    return () => { current = false; clearTimeout(timer); };
  }, [query]);

  const go = (path: string) => () => router.push(path);
  const actions: Entry[] = [
    { key: "new", label: "New document", icon: FilePlus2, run: () => void api.create({}).then((r) => router.push(`/d/${r.document.id}`), (e) => toastError(messageOf(e))) },
    { key: "starred", label: "Go to starred", icon: Star, run: go("/starred") },
    { key: "shared", label: "Go to shared with me", icon: UsersRound, run: go("/shared") },
    { key: "trash", label: "Go to trash", icon: Trash2, run: go("/trash") },
    { key: "theme", label: "Switch light / dark", icon: Moon, run: toggleTheme },
  ].filter((a) => a.label.toLowerCase().includes(query.trim().toLowerCase()));
  const found: Entry[] = documents.map((d) => ({ key: d.id, label: d.title, note: d.role === "owner" ? "You" : d.owner.name, dot: ROLE_LOOK[d.role].dot, icon: FileText, run: go(`/d/${d.id}`) }));
  const entries = [...found, ...actions];

  function pick(entry?: Entry) {
    if (!entry) return;
    onClose();
    entry.run();
  }
  function onKeyDown(e: React.KeyboardEvent) {
    const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (step && entries.length) { e.preventDefault(); setAt((at + step + entries.length) % entries.length); }
    if (e.key === "Enter") { e.preventDefault(); pick(entries[at]); }
  }
  const row = (entry: Entry, i: number) => (
    <button key={entry.key} id={`quick-${i}`} type="button" role="option" aria-selected={i === at} tabIndex={-1} onMouseMove={() => setAt(i)} onClick={() => pick(entry)} className={cn("flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left", i === at && "bg-muted")}>
      <entry.icon className="size-4 shrink-0 text-subtle" />
      <span className="min-w-0 flex-1 truncate font-medium">{entry.label}</span>
      {entry.note && <span className="flex items-center gap-1.5 text-xs text-subtle"><span className={cn("size-1.5 rounded-full", entry.dot)} />{entry.note}</span>}
      {i === at && <CornerDownLeft className="size-3.5 text-subtle" />}
    </button>
  );

  return (
    <dialog ref={dialog} aria-label="Quick search" onCancel={(e) => { e.preventDefault(); onClose(); }} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }} className="rise mx-auto mt-[12vh] w-[min(38rem,calc(100vw-2rem))] rounded-3xl bg-surface text-foreground shadow-pop">
      <div className="flex items-center gap-3 border-b px-5">
        <Search className="size-[18px] text-subtle" />
        <input autoFocus role="combobox" aria-expanded aria-controls="quick-list" aria-activedescendant={entries[at] && `quick-${at}`} value={query} maxLength={100} onChange={(e) => { setQuery(e.target.value); setAt(0); }} onKeyDown={onKeyDown} placeholder="Find a document or do something" className="h-14 flex-1 bg-transparent text-base outline-none" />
        <kbd className="rounded-md border px-1.5 py-0.5 text-[11px] text-subtle">Esc</kbd>
      </div>
      <div id="quick-list" role="listbox" aria-label="Results" className="max-h-[50vh] overflow-y-auto p-2">
        {found.length > 0 && <p className="px-3 pt-2 pb-1 text-xs font-semibold text-subtle">Documents</p>}
        {found.map(row)}
        {actions.length > 0 && <p className="px-3 pt-3 pb-1 text-xs font-semibold text-subtle">Actions</p>}
        {actions.map((a, i) => row(a, found.length + i))}
        {!entries.length && <p className="px-3 py-8 text-center text-subtle">{results.for === query.trim() ? `Nothing matches “${query}”` : "Searching…"}</p>}
      </div>
    </dialog>
  );
}

/** Ctrl+K anywhere: jump to a document or run a command. */
export function QuickSearch() {
  const { open, setOpen } = useQuickSearch();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setOpen(!useQuickSearch.getState().open); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setOpen]);
  return open ? <Palette onClose={() => setOpen(false)} /> : null;
}
