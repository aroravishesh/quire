import { BadgeCheck, PenLine, Send } from "lucide-react";
import { Menu } from "@/components/ui/menu";
import { DotLabel, STATUS_LOOK } from "@/components/ui/role-badge";
import type { Role, Status } from "@/lib/types";

/** Editors move work between draft and review. Approving, and reopening what was approved, is for the owner. */
export function StatusMenu({ status, role, onChange }: { status: Status; role: Role; onChange: (status: Status) => void }) {
  const label = <DotLabel dot={STATUS_LOOK[status].dot}><span className="max-md:sr-only">{STATUS_LOOK[status].label}</span></DotLabel>;
  const owner = role === "owner";
  const steps = [
    { label: "Send for review", icon: Send, to: "review" as const, allowed: status === "draft" },
    { label: "Approve and lock", icon: BadgeCheck, to: "approved" as const, allowed: owner && status !== "approved" },
    { label: status === "approved" ? "Reopen for editing" : "Back to draft", icon: PenLine, to: "draft" as const, allowed: status === "review" || (owner && status === "approved") },
  ].filter((s) => s.allowed);
  if (!steps.length || (!owner && role !== "editor")) return label;
  return (
    <Menu
      label="Change status"
      className="top-full left-0 mt-1"
      triggerClassName="rounded-full"
      trigger={label}
      items={steps.map(({ label, icon, to }) => ({ label, icon, onSelect: () => onChange(to) }))}
    />
  );
}
