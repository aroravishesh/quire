"use client";

import { X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { api, messageOf } from "@/lib/api";
import { exactTime, plural } from "@/lib/format";
import type { VersionSummary } from "@/lib/types";
import { cn } from "@/lib/utils";

/** Remounted (by key) whenever the document's revision changes, so the list is always current. */
export function HistoryPanel({ documentId, selected, onSelect, onClose }: { documentId: string; selected: string | null; onSelect: (id: string | null) => void; onClose: () => void }) {
  const [versions, setVersions] = useState<VersionSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let current = true;
    api.versions(documentId).then(
      (r) => { if (current) setVersions(r.versions); },
      (e) => { if (current) setError(messageOf(e)); },
    );
    return () => { current = false; };
  }, [documentId]);

  const row = (active: boolean) => cn("w-full rounded-xl px-3 py-2.5 text-left transition-colors", active ? "bg-primary-soft" : "hover:bg-muted");
  return (
    <aside aria-label="Version history" className="no-print absolute inset-y-0 right-0 z-20 flex w-80 max-w-full flex-col border-l bg-surface shadow-pop lg:static lg:shadow-none">
      <div className="flex items-center justify-between py-3 pr-3 pl-5">
        <h2 className="font-bold">Version history</h2>
        <Button variant="ghost" size="icon" aria-label="Close version history" onClick={onClose}><X /></Button>
      </div>
      <div className="flex-1 space-y-1 overflow-y-auto px-2 pb-4">
        <button type="button" aria-pressed={!selected} onClick={() => onSelect(null)} className={row(!selected)}>
          <span className="block font-semibold">Current version</span>
        </button>
        {versions?.map((v) => (
          <button key={v.id} type="button" aria-pressed={selected === v.id} onClick={() => onSelect(v.id)} className={row(selected === v.id)}>
            <span className="block font-semibold">{exactTime(v.editedAt)}</span>
            <span className="block text-[13px] text-muted-foreground">{v.editedBy?.name ?? "Unknown"} · {plural(v.words, "word")}</span>
            <span className="block truncate text-[13px] text-subtle">{v.excerpt}</span>
          </button>
        ))}
        {error && <p role="alert" className="px-3 py-2 text-danger">{error}</p>}
        {versions?.length === 0 && <p className="px-3 py-2 text-subtle">Earlier versions appear here once the document has been changed.</p>}
      </div>
    </aside>
  );
}
