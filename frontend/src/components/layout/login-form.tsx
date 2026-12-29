"use client";

import { ArrowRight } from "lucide-react";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from "@/lib/session";
import { Field, FormError, PasswordField, SwitchForm, useEnter } from "./auth-fields";

export function LoginForm() {
  const { enter, busy, error } = useEnter();
  return (
    <>
      <h2 className="mt-8 text-3xl font-bold tracking-tight lg:mt-0">Welcome back</h2>
      <SwitchForm question="New to Quire?" action="Create an account" href="/signup" />
      <form
        className="mt-6 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          void enter(() => api.login(String(data.get("email")), String(data.get("password"))));
        }}
      >
        <Field label="Email" name="email" type="email" autoComplete="username" />
        <PasswordField autoComplete="current-password" />
        {error && <FormError>{error}</FormError>}
        <Button type="submit" disabled={busy} className="h-11 w-full">{busy ? "Signing in…" : "Sign in"}</Button>
      </form>

      <div className="my-6 flex items-center gap-3 text-xs text-subtle before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">or look around as a demo person</div>
      <ul className="divide-y overflow-hidden rounded-2xl border shadow-card">
        {DEMO_ACCOUNTS.map((person) => (
          <li key={person.email}>
            <button type="button" disabled={busy} onClick={() => enter(() => api.login(person.email, DEMO_PASSWORD))} className="group flex w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-muted focus-visible:-outline-offset-2 disabled:opacity-60">
              <Avatar person={person} />
              <span className="min-w-0 flex-1">
                <span className="block font-semibold">{person.name}</span>
                <span className="block truncate text-[13px] text-subtle">{person.note}</span>
              </span>
              <ArrowRight className="size-4 text-subtle group-hover:text-foreground" />
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-[13px] text-subtle">To be two people at once, open a private window for the second.</p>
    </>
  );
}
