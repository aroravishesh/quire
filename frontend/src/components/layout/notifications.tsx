"use client";

import { Bell } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { ROLE_LOOK } from "@/components/ui/role-badge";
import { api } from "@/lib/api";
import { exactTime, timeAgo } from "@/lib/format";
import type { Notice, ShareRole } from "@/lib/types";
import { cn } from "@/lib/utils";

const CHECK_EVERY_MS = 30_000;

function sentence({ type, detail }: Notice) {
  if (type === "shared") return `gave you access (${ROLE_LOOK[detail as ShareRole]?.label.toLowerCase() ?? detail}) to`;
  if (type === "owner_changed") return "made you the owner of";
  if (type === "status_changed") return { draft: "moved back to draft", review: "sent for review", approved: "approved" }[detail] ?? "changed the status of";
  return "commented on";
}

export function Notifications() {
  const [notices, setNotices] = useState<Notice[]>([]);
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const unread = notices.filter((n) => !n.read).length;

  useEffect(() => {
    let current = true;
    // Quiet on failure: the page itself already says when the server cannot be reached.
    const load = () => { if (!document.hidden) api.notifications().then((r) => { if (current) setNotices(r.notifications); }, () => {}); };
    load();
    const timer = setInterval(load, CHECK_EVERY_MS);
    window.addEventListener("focus", load);
    return () => { current = false; clearInterval(timer); window.removeEventListener("focus", load); };
  }, []);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("pointerdown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);

  function toggle() {
    if (open) {
      setOpen(false);
      setNotices((all) => all.map((n) => ({ ...n, read: true })));
    } else {
      setOpen(true);
      if (unread) api.readNotifications().catch(() => {});
    }
  }

  return (
    <div ref={root} className="relative">
      <button type="button" onClick={toggle} aria-expanded={open} aria-label={unread ? `Notifications, ${unread} new` : "Notifications"} title="Notifications" className="relative grid size-9 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground">
        <Bell className="size-[18px]" />
        {unread > 0 && <span aria-hidden className="absolute top-1.5 right-1.5 size-2.5 rounded-full bg-dot-red ring-2 ring-surface" />}
      </button>
      {open && (
        <section aria-label="Notifications" className="rise fixed inset-x-3 top-14 z-40 max-h-[70vh] overflow-y-auto rounded-2xl bg-surface p-2 shadow-pop sm:absolute sm:inset-x-auto sm:top-full sm:right-0 sm:mt-2 sm:w-96">
          <h2 className="px-3 pt-2 pb-2 text-[15px] font-bold tracking-tight">Notifications</h2>
          {notices.length === 0 && <p className="px-3 pb-4 text-subtle">When someone shares with you or comments, it shows up here.</p>}
          {notices.map((n) => (
            <Link key={n.id} href={`/d/${n.document.id}`} onClick={() => setOpen(false)} className="flex gap-3 rounded-xl px-3 py-2.5 hover:bg-muted">
              <Avatar person={n.actor} />
              <span className="min-w-0 flex-1">
                <span className="block"><b className="font-semibold">{n.actor.name}</b> {sentence(n)} <b className="font-semibold">{n.document.title}</b></span>
                {n.type === "commented" && <span className="block truncate text-muted-foreground">“{n.detail}”</span>}
                <time dateTime={n.at} title={exactTime(n.at)} className="text-xs text-subtle">{timeAgo(n.at)}</time>
              </span>
              <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", !n.read && "bg-dot-blue")}>{!n.read && <span className="sr-only">New</span>}</span>
            </Link>
          ))}
        </section>
      )}
    </div>
  );
}
