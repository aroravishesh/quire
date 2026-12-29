import { cn } from "@/lib/utils";

/** A strip under the toolbar for things that need a decision or an explanation. */
export function NoticeBar({ tone, children, actions }: { tone: "info" | "warning" | "danger"; children: React.ReactNode; actions?: React.ReactNode }) {
  const look = { info: "bg-primary-soft text-primary-text", warning: "bg-warning-soft text-warning", danger: "bg-danger-soft text-danger" }[tone];
  return (
    <div role={tone === "info" ? "status" : "alert"} className={cn("no-print flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-b px-4 py-2.5 font-medium", look)}>
      <span>{children}</span>
      {actions && <span className="flex gap-2">{actions}</span>}
    </div>
  );
}
