"use client";

import type { LucideIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

export type MenuItem = { label: string; icon: LucideIcon; onSelect: () => void; danger?: boolean };

type MenuProps = {
  label: string;
  items: MenuItem[];
  trigger: React.ReactNode;
  triggerClassName?: string;
  header?: React.ReactNode;
  /** Which way it opens. */
  className?: string;
};

export function Menu({ label, items, trigger, triggerClassName, header, className = "right-0 top-full mt-1" }: MenuProps) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    root.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
    const onDown = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  function onKeyDown(e: React.KeyboardEvent) {
    if (!open) return;
    if (e.key === "Escape") { setOpen(false); button.current?.focus(); }
    if (e.key === "Tab") setOpen(false);
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const all = [...(root.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])];
    const at = all.indexOf(document.activeElement as HTMLElement);
    all[(at + (e.key === "ArrowDown" ? 1 : -1) + all.length) % all.length]?.focus();
  }

  return (
    <div ref={root} className="relative" onKeyDown={onKeyDown}>
      <button ref={button} type="button" aria-label={label} title={label} aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)} className={triggerClassName}>
        {trigger}
      </button>
      {open && (
        <div className={cn("rise absolute z-30 min-w-52 rounded-2xl bg-surface p-1.5 shadow-pop", className)}>
          {header}
          <div role="menu" aria-label={label}>
            {items.map(({ label: text, icon: Icon, onSelect, danger }) => (
              <button
                key={text}
                type="button"
                role="menuitem"
                onClick={() => { setOpen(false); onSelect(); }}
                className={cn("flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left font-medium whitespace-nowrap hover:bg-muted", danger ? "text-danger" : "text-foreground")}
              >
                <Icon className={cn("size-4", !danger && "text-subtle")} />
                {text}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
