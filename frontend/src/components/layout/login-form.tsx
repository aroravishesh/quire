"use client";

import { ArrowRight } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { api, messageOf } from "@/lib/api";
import { DEMO_ACCOUNTS, DEMO_PASSWORD, safeNext, useSession } from "@/lib/session";

const field = "mt-1.5 h-11 w-full rounded-xl border bg-surface px-3.5 outline-none focus:border-primary focus:ring-3 focus:ring-primary/15";

export function LoginForm() {
  const router = useRouter();
  const next = useSearchParams().get("next");
  const setUser = useSession((s) => s.setUser);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signIn(email: string, password: string) {
    setBusy(true);
    setError(null);
    try {
      const { user } = await api.login(email, password);
      setUser(user);
      router.replace(safeNext(next, location.origin));
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
    }
  }

  return (
    <>
      <h2 className="mt-10 text-2xl font-bold tracking-tight">Try it as someone</h2>
      <p className="mt-1 text-muted-foreground">Three demo people, already sharing documents. To be two people at once, open a private window for the second.</p>
      <div className="mt-5 space-y-2">
        {DEMO_ACCOUNTS.map((person) => (
          <button
            key={person.email}
            type="button"
            disabled={busy}
            onClick={() => signIn(person.email, DEMO_PASSWORD)}
            className="group flex w-full items-center gap-3 rounded-2xl border p-3 text-left shadow-card transition-colors hover:border-primary hover:bg-primary-soft disabled:opacity-60"
          >
            <Avatar person={person} className="size-10 text-xs" />
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">{person.name}</span>
              <span className="block truncate text-[13px] text-subtle">{person.note}</span>
            </span>
            <ArrowRight className="size-4 text-subtle group-hover:text-primary" />
          </button>
        ))}
      </div>

      <div className="my-6 flex items-center gap-3 text-xs text-subtle before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">or use an email and password</div>

      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          void signIn(String(data.get("email")), String(data.get("password")));
        }}
      >
        <label className="block font-medium">Email<input name="email" type="email" required autoComplete="username" className={field} /></label>
        <label className="block font-medium">Password<input name="password" type="password" required autoComplete="current-password" className={field} /></label>
        {error && <p role="alert" className="rounded-xl bg-danger-soft px-3.5 py-2.5 font-medium text-danger">{error}</p>}
        <Button type="submit" disabled={busy} className="h-11 w-full">{busy ? "Signing in…" : "Sign in"}</Button>
      </form>
    </>
  );
}
