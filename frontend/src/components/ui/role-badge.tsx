import type { Role } from "@/lib/types";
import { cn } from "@/lib/utils";

const LOOK: Record<Role, { label: string; className: string }> = {
  owner: { label: "Owner", className: "bg-primary-soft text-primary-text" },
  editor: { label: "Can edit", className: "bg-success-soft text-success" },
  viewer: { label: "View only", className: "bg-warning-soft text-warning" },
};

export function RoleBadge({ role }: { role: Role }) {
  const { label, className } = LOOK[role];
  return <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap", className)}>{label}</span>;
}
