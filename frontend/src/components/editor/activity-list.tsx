"use client";

import { Download } from "lucide-react";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { buttonVariants } from "@/components/ui/button";
import { ROLE_LOOK } from "@/components/ui/role-badge";
import { api, messageOf } from "@/lib/api";
import { exactTime, timeAgo } from "@/lib/format";
import type { ActivityEntry, ShareRole } from "@/lib/types";

function describe({ type, detail, person }: ActivityEntry) {
  const who = person?.name ?? "someone";
  const role = ROLE_LOOK[detail as ShareRole]?.label.toLowerCase() ?? detail;
  const text: Record<ActivityEntry["type"], string> = {
    created: "created the document",
    imported: `imported it from ${detail}`,
    copied: "made this copy",
    renamed: `renamed it to “${detail}”`,
    edited: "edited the text",
    version_restored: "restored an earlier version",
    shared: `gave ${who} access: ${role}`,
    role_changed: `changed ${who}'s access: ${role}`,
    access_removed: `removed ${who}`,
    left: "left the document",
    owner_changed: `made ${who} the owner`,
    status_changed: { draft: "moved it back to draft", review: "sent it for review", approved: "approved it" }[detail] ?? "changed the status",
    commented: `commented: “${detail}”`,
    resolved: `resolved “${detail}”`,
    trashed: "moved it to the trash",
    restored: "took it out of the trash",
  };
  return text[type];
}

export function ActivityList({ documentId }: { documentId: string }) {
  const [entries, setEntries] = useState<ActivityEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let current = true;
    api.activity(documentId).then((r) => { if (current) setEntries(r.activity); }, (e) => { if (current) setError(messageOf(e)); });
    return () => { current = false; };
  }, [documentId]);

  if (error) return <p role="alert" className="p-5 text-danger">{error}</p>;
  return (
    <>
    <a href={api.activityCsvUrl(documentId)} download className={buttonVariants({ variant: "secondary", size: "sm", className: "mx-5 mt-4 self-start" })}><Download /> Download the full log</a>
    <ol className="space-y-4 p-5">
      {entries?.map((entry) => (
        <li key={entry.id} className="flex gap-3">
          {entry.actor && <Avatar person={entry.actor} className="size-7 text-[10px]" />}
          <span className="min-w-0 flex-1">
            <span className="block [overflow-wrap:anywhere]"><b className="font-semibold">{entry.actor?.name ?? "Someone"}</b> {describe(entry)}</span>
            <time dateTime={entry.at} title={exactTime(entry.at)} className="text-xs text-subtle">{timeAgo(entry.at)}</time>
          </span>
        </li>
      ))}
      {entries?.length === 0 && <li className="text-subtle">Nothing recorded yet.</li>}
    </ol>
    </>
  );
}
