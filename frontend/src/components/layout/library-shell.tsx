"use client";

import { FileText, Menu as MenuIcon, Search, Star, Trash2, UserRound, UsersRound, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Logo } from "./logo";
import { Notifications } from "./notifications";
import { openQuickSearch } from "./quick-search";
import { ThemeToggle } from "./theme-toggle";
import { UserMenu } from "./user-menu";

const NAV = [
  { href: "/", label: "All documents", icon: FileText },
  { href: "/mine", label: "Owned by me", icon: UserRound },
  { href: "/shared", label: "Shared with me", icon: UsersRound },
  { href: "/starred", label: "Starred", icon: Star },
  { href: "/trash", label: "Trash", icon: Trash2 },
];

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <>
      <nav aria-label="Main" className="flex-1 space-y-1 px-3 py-3">
        <p className="px-4 pb-1 text-xs font-semibold text-subtle">Library</p>
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              onClick={onNavigate}
              aria-current={active ? "page" : undefined}
              className={cn("flex h-10 items-center gap-3 rounded-2xl px-4 transition-colors", active ? "bg-foreground font-semibold text-background shadow-card" : "font-medium text-muted-foreground hover:bg-muted hover:text-foreground")}
            >
              <Icon className="size-[18px]" strokeWidth={active ? 2.2 : 1.8} />
              {label}
            </Link>
          );
        })}
      </nav>
      <div className="mx-3 border-t py-3"><UserMenu /></div>
    </>
  );
}

export function LibraryShell({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="flex h-dvh overflow-hidden">
      <aside className="hidden w-[248px] shrink-0 flex-col border-r bg-surface md:flex">
        <Link href="/" className="flex h-16 items-center px-5" aria-label="Quire home"><Logo /></Link>
        <SidebarContent />
      </aside>

      {open && (
        <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <div className="absolute inset-0 bg-slate-950/45" onClick={() => setOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-64 flex-col bg-surface">
            <div className="flex h-16 items-center justify-between px-4">
              <Logo />
              <Button variant="ghost" size="icon" aria-label="Close navigation" autoFocus onClick={() => setOpen(false)}><X /></Button>
            </div>
            <SidebarContent onNavigate={() => setOpen(false)} />
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-14 shrink-0 items-center gap-2 border-b bg-surface px-3 md:h-16 md:px-8">
          <Button variant="ghost" size="icon" className="md:hidden" aria-label="Open navigation" onClick={() => setOpen(true)}><MenuIcon /></Button>
          <span className="md:hidden"><Logo /></span>
          <button type="button" onClick={openQuickSearch} aria-label="Quick search" className="ml-auto flex h-9 items-center gap-2.5 rounded-full text-muted-foreground transition-colors hover:text-foreground max-md:size-9 max-md:justify-center max-md:hover:bg-muted md:mr-auto md:ml-0 md:w-80 md:border md:bg-background md:px-3.5 md:hover:border-border-strong">
            <Search className="size-4" />
            <span className="hidden flex-1 text-left md:block">Find or do anything</span>
            <kbd className="hidden rounded-md border bg-surface px-1.5 text-[11px] md:block">Ctrl K</kbd>
          </button>
          <ThemeToggle />
          <Notifications />
          <span className="md:hidden"><UserMenu compact /></span>
        </header>
        <main className="flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-6xl px-4 pt-4 pb-24 md:px-8 md:pt-6">{children}</div>
        </main>
      </div>
    </div>
  );
}
