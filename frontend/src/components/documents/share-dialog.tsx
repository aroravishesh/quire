"use client";

import { CalendarX2, Crown, Link2, UserMinus } from "lucide-react";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { ConfirmModal, Modal } from "@/components/ui/modal";
import { ROLE_LOOK } from "@/components/ui/role-badge";
import { api, messageOf } from "@/lib/api";
import { dayOf } from "@/lib/format";
import { toast } from "@/lib/toast";
import type { DocumentSummary, ShareRole, User } from "@/lib/types";

const input = "h-10 rounded-xl border bg-surface px-3 outline-none focus:border-primary focus:ring-3 focus:ring-primary/15";

function RoleSelect({ value, label, onChange }: { value: ShareRole; label: string; onChange: (role: ShareRole) => void }) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as ShareRole)} className={`${input} pr-1 font-medium`}>
      <option value="viewer">Can view</option>
      <option value="commenter">Can comment</option>
      <option value="editor">Can edit</option>
    </select>
  );
}

function PersonRow({ person, note, children }: { person: User; note?: string; children: React.ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 py-2.5">
      <Avatar person={person} />
      <span className="min-w-0 flex-1 max-sm:basis-[calc(100%-3.5rem)]">
        <span className="block truncate font-semibold">{person.name}</span>
        <span className="block truncate text-[13px] text-subtle">{note ?? person.email}</span>
      </span>
      {children}
    </li>
  );
}

/** The owner manages access here. Everyone else can see who else is in the document. */
export function ShareDialog({ document: doc, onClose, onChanged }: { document: DocumentSummary; onClose: () => void; onChanged: () => void }) {
  const [people, setPeople] = useState(doc.people);
  const [directory, setDirectory] = useState<User[]>([]);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<ShareRole>("editor");
  const [until, setUntil] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [heir, setHeir] = useState<User | null>(null);
  const isOwner = doc.role === "owner";

  useEffect(() => {
    // Suggestions are a convenience; typing an email works without them.
    if (isOwner) api.people().then((r) => setDirectory(r.people), () => {});
  }, [isOwner]);

  async function act(work: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await work();
      onChanged();
    } catch (e) {
      setError(messageOf(e));
    }
    setBusy(false);
  }

  const share = (to: string, as: ShareRole, expiresAt?: string | null) => act(async () => {
    setPeople((await api.share(doc.id, to, as, expiresAt)).document.people);
    setEmail("");
    setUntil("");
  });
  /** Access lasts to the end of the chosen day, in this person's own time zone. */
  const endOf = (day: string) => (day ? new Date(`${day}T23:59:59`).toISOString() : null);
  const remove = (id: string) => act(async () => {
    await api.unshare(doc.id, id);
    setPeople((all) => all.filter((p) => p.user.id !== id));
  });

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(`${location.origin}/d/${doc.id}`);
      toast("Link copied. It only opens for people listed here.");
    } catch {
      setError("Your browser did not allow copying. Copy the address from the address bar instead.");
    }
  }

  const suggestions = directory.filter((u) => !people.some((p) => p.user.id === u.id));

  return (
    <Modal title={isOwner ? `Share “${doc.title}”` : "People with access"} onClose={onClose}>
      {isOwner && (
        <>
          <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); void share(email, role, endOf(until)); }}>
            <input type="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email address" aria-label="Email address" className={`${input} min-w-0 flex-1 basis-40`} />
            <RoleSelect label="Access for this person" value={role} onChange={setRole} />
            <Button type="submit" disabled={busy}>Share</Button>
            <label className="flex w-full items-center gap-2 text-[13px] text-muted-foreground">
              Access ends
              <input type="date" value={until} min={new Date().toLocaleDateString("en-CA")} onChange={(e) => setUntil(e.target.value)} className={`${input} h-8`} />
              <span className="text-subtle">{until ? "at the end of that day" : "optional"}</span>
            </label>
          </form>
          {suggestions.length > 0 && (
            <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[13px]">
              <span className="text-subtle">Suggested:</span>
              {suggestions.slice(0, 5).map((u) => (
                <button key={u.id} type="button" onClick={() => setEmail(u.email)} className="flex items-center gap-1.5 rounded-full border py-1 pr-2.5 pl-1 font-medium hover:border-primary hover:bg-primary-soft">
                  <Avatar person={u} className="size-5 text-[8px]" />{u.name}
                </button>
              ))}
            </div>
          )}
        </>
      )}
      {error && <p role="alert" className="mt-3 rounded-xl bg-danger-soft px-3.5 py-2.5 font-medium text-danger">{error}</p>}

      <ul className="mt-4 divide-y border-t">
        <PersonRow person={doc.owner} note={isOwner ? "You" : undefined}><span className="pr-2 font-medium text-subtle">Owner</span></PersonRow>
        {people.map(({ user, role, expiresAt, expired }) => (
          <PersonRow key={user.id} person={user} note={expiresAt ? (expired ? "Access ended" : `Access until ${dayOf(expiresAt)}`) : undefined}>
            {isOwner ? (
              <>
                <RoleSelect label={`Access for ${user.name}`} value={role} onChange={(next) => share(user.email, next)} />
                {expiresAt && <Button variant="ghost" size="icon" disabled={busy} aria-label={`Remove the end date for ${user.name}`} title="Remove the end date" onClick={() => share(user.email, role, null)}><CalendarX2 /></Button>}
                <Button variant="ghost" size="icon" disabled={busy || expired} aria-label={`Make ${user.name} the owner`} title={`Make ${user.name} the owner`} onClick={() => setHeir(user)}><Crown /></Button>
                <Button variant="ghost" size="icon" disabled={busy} aria-label={`Remove ${user.name}`} title={`Remove ${user.name}`} onClick={() => remove(user.id)}><UserMinus /></Button>
              </>
            ) : (
              <span className="pr-2 font-medium text-subtle">{ROLE_LOOK[role].label}</span>
            )}
          </PersonRow>
        ))}
      </ul>
      <div className="mt-4 flex items-center justify-between gap-3">
        <Button variant="secondary" onClick={copyLink}><Link2 /> Copy link</Button>
        <Button variant="ghost" onClick={onClose}>Done</Button>
      </div>
      {heir && (
        <ConfirmModal
          title={`Make ${heir.name} the owner?`}
          text={`${heir.name} will decide who has access and can delete the document. You will still be able to edit it. Only ${heir.name} can give it back.`}
          confirm="Change owner"
          onClose={() => setHeir(null)}
          onConfirm={() => act(async () => { await api.transfer(doc.id, heir.id); onClose(); toast(`${heir.name} now owns “${doc.title}”.`); })}
        />
      )}
    </Modal>
  );
}
