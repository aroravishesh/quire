"use client";

import { Link2, UserMinus } from "lucide-react";
import { useEffect, useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { api, messageOf } from "@/lib/api";
import { toast } from "@/lib/toast";
import type { DocumentSummary, ShareRole, User } from "@/lib/types";

const input = "h-10 rounded-xl border bg-surface px-3 outline-none focus:border-primary focus:ring-3 focus:ring-primary/15";

function RoleSelect({ value, label, onChange }: { value: ShareRole; label: string; onChange: (role: ShareRole) => void }) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value as ShareRole)} className={`${input} pr-1 font-medium`}>
      <option value="viewer">Can view</option>
      <option value="editor">Can edit</option>
    </select>
  );
}

function PersonRow({ person, note, children }: { person: User; note?: string; children: React.ReactNode }) {
  return (
    <li className="flex items-center gap-3 py-2">
      <Avatar person={person} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{person.name}{note && <span className="font-normal text-subtle"> {note}</span>}</span>
        <span className="block truncate text-[13px] text-subtle">{person.email}</span>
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
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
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

  const share = (to: string, as: ShareRole) => act(async () => {
    setPeople((await api.share(doc.id, to, as)).document.people);
    setEmail("");
  });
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
          <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); void share(email, role); }}>
            <input type="email" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email address" aria-label="Email address" className={`${input} min-w-0 flex-1 basis-40`} />
            <RoleSelect label="Access for this person" value={role} onChange={setRole} />
            <Button type="submit" disabled={busy}>Share</Button>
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
        <PersonRow person={doc.owner} note={isOwner ? "(you)" : undefined}><span className="pr-2 font-medium text-subtle">Owner</span></PersonRow>
        {people.map(({ user, role }) => (
          <PersonRow key={user.id} person={user}>
            {isOwner ? (
              <>
                <RoleSelect label={`Access for ${user.name}`} value={role} onChange={(next) => share(user.email, next)} />
                <Button variant="ghost" size="icon" disabled={busy} aria-label={`Remove ${user.name}`} title={`Remove ${user.name}`} onClick={() => remove(user.id)}><UserMinus /></Button>
              </>
            ) : (
              <span className="pr-2 font-medium text-subtle">{role === "editor" ? "Can edit" : "Can view"}</span>
            )}
          </PersonRow>
        ))}
      </ul>
      <div className="mt-4 flex items-center justify-between gap-3">
        <Button variant="secondary" onClick={copyLink}><Link2 /> Copy link</Button>
        <Button variant="ghost" onClick={onClose}>Done</Button>
      </div>
    </Modal>
  );
}
