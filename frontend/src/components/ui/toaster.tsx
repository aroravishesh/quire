"use client";

import { CircleAlert, Info, X } from "lucide-react";
import { useToasts } from "@/lib/toast";

export function Toaster() {
  const { toasts, remove } = useToasts();
  return (
    <div role="status" aria-live="polite" className="no-print pointer-events-none fixed inset-x-4 bottom-4 z-50 flex flex-col items-center gap-2">
      {toasts.map((t) => (
        <div key={t.id} className="rise pointer-events-auto flex max-w-lg items-center gap-3 rounded-2xl bg-slate-900 py-2.5 pr-2.5 pl-4 text-white shadow-pop dark:ring-1 dark:ring-white/15">
          {t.tone === "error" ? <CircleAlert className="size-4 shrink-0 text-red-400" /> : <Info className="size-4 shrink-0 text-blue-400" />}
          <span className="font-medium">{t.text}</span>
          {t.action && (
            <button type="button" className="rounded-full px-2.5 py-1 font-semibold text-blue-300 hover:bg-white/10" onClick={() => { t.action?.run(); remove(t.id); }}>
              {t.action.label}
            </button>
          )}
          <button type="button" aria-label="Dismiss" className="grid size-7 shrink-0 place-items-center rounded-full text-slate-400 hover:bg-white/10 hover:text-white" onClick={() => remove(t.id)}>
            <X className="size-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
