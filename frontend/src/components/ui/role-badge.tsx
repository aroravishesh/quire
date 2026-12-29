import type { Role, Status } from "@/lib/types";
import { cn } from "@/lib/utils";

export const ROLE_LOOK: Record<Role, { label: string; dot: string }> = {
  owner: { label: "Owner", dot: "bg-dot-blue" },
  editor: { label: "Can edit", dot: "bg-dot-green" },
  commenter: { label: "Can comment", dot: "bg-dot-plum" },
  viewer: { label: "View only", dot: "bg-dot-amber" },
};

export const STATUS_LOOK: Record<Status, { label: string; dot: string }> = {
  draft: { label: "Draft", dot: "bg-border-strong" },
  review: { label: "In review", dot: "bg-dot-amber" },
  approved: { label: "Approved", dot: "bg-dot-green" },
};

/** Colour lives in the dot; the words stay black so they are easy to read. */
export function DotLabel({ dot, children, className }: { dot: string; children: React.ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex h-7 items-center gap-2 rounded-full border bg-surface px-2.5 text-xs font-semibold whitespace-nowrap text-foreground shadow-card", className)}>
      <span aria-hidden className={cn("size-[7px] shrink-0 rounded-full", dot)} />
      {children}
    </span>
  );
}

export function RoleBadge({ role }: { role: Role }) {
  return <DotLabel dot={ROLE_LOOK[role].dot}>{ROLE_LOOK[role].label}</DotLabel>;
}
