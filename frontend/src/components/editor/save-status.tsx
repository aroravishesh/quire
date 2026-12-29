import type { SaveState } from "@/lib/syncer";
import { cn } from "@/lib/utils";

export function SaveStatus({ state, onRetry }: { state: SaveState; onRetry: () => void }) {
  const base = "flex items-center gap-2 text-[13px] font-medium whitespace-nowrap text-foreground";
  const dot = (color: string) => <span aria-hidden className={cn("size-[7px] rounded-full", color)} />;
  if (state.kind === "saved") return <span role="status" className={base}>{dot("bg-dot-green")}<span className="max-sm:sr-only">Saved</span></span>;
  if (state.kind === "unsaved" || state.kind === "saving") return <span role="status" className={base}>{dot("animate-pulse bg-dot-amber")}<span className="max-sm:sr-only">Saving…</span></span>;
  return <button type="button" onClick={onRetry} title={state.kind === "conflict" ? undefined : state.message} className={base}>{dot("bg-dot-red")} Not saved</button>;
}
