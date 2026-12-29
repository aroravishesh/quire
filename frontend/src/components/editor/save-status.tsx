import { Check, CloudAlert, LoaderCircle } from "lucide-react";
import type { SaveState } from "@/lib/autosaver";

export function SaveStatus({ state, onRetry }: { state: SaveState; onRetry: () => void }) {
  const base = "flex items-center gap-1.5 text-[13px] font-medium whitespace-nowrap";
  if (state.kind === "saved") return <span role="status" className={`${base} text-subtle`}><Check className="size-3.5" /> Saved</span>;
  if (state.kind === "unsaved" || state.kind === "saving") {
    return <span role="status" className={`${base} text-subtle`}><LoaderCircle className="size-3.5 animate-spin" /> Saving…</span>;
  }
  return (
    <button type="button" onClick={onRetry} title={state.kind === "conflict" ? undefined : state.message} className={`${base} text-danger`}>
      <CloudAlert className="size-3.5" /> Not saved
    </button>
  );
}
