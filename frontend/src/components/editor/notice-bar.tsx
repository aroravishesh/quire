import { cn } from "@/lib/utils";

/** A strip under the toolbar for things that need a decision or an explanation. */
export function NoticeBar({ tone, children, actions }: { tone: "info" | "warning" | "danger"; children: React.ReactNode; actions?: React.ReactNode }) {
  const look = { info: "bg-primary-soft", warning: "bg-warning-soft", danger: "bg-danger-soft" }[tone];
  const dot = { info: "bg-dot-blue", warning: "bg-dot-amber", danger: "bg-dot-red" }[tone];
  return (
    <div role={tone === "info" ? "status" : "alert"} className={cn("no-print flex flex-wrap items-center justify-center gap-x-4 gap-y-2 border-b px-4 py-2.5 font-medium text-foreground", look)}>
      <span><span aria-hidden className={cn("mr-2.5 inline-block size-2 rounded-full align-middle", dot)} />{children}</span>
      {actions && <span className="flex gap-2">{actions}</span>}
    </div>
  );
}
