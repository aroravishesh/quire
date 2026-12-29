import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type PanelTab = "comments" | "activity" | "history";
const LABELS: Record<PanelTab, string> = { comments: "Comments", activity: "Activity", history: "History" };

export function SidePanel({ tab, tabs, onTab, onClose, children }: { tab: PanelTab; tabs: PanelTab[]; onTab: (tab: PanelTab) => void; onClose: () => void; children: React.ReactNode }) {
  return (
    <aside aria-label={LABELS[tab]} className="no-print absolute inset-y-0 right-0 z-20 flex w-[22rem] max-w-full flex-col border-l bg-surface shadow-pop xl:static xl:shadow-none">
      <div className="flex items-center gap-1 border-b py-2.5 pr-2.5 pl-3">
        <div role="tablist" aria-label="Side panel" className="flex flex-1 gap-1">
          {tabs.map((t) => (
            <button key={t} type="button" role="tab" aria-selected={t === tab} onClick={() => onTab(t)} className={cn("rounded-full px-3 py-1.5 text-[13px] font-semibold transition-colors", t === tab ? "bg-foreground text-background" : "text-muted-foreground hover:bg-muted")}>
              {LABELS[t]}
            </button>
          ))}
        </div>
        <Button variant="ghost" size="icon" aria-label="Close side panel" onClick={onClose}><X /></Button>
      </div>
      <div role="tabpanel" className="flex min-h-0 flex-1 flex-col overflow-y-auto">{children}</div>
    </aside>
  );
}
