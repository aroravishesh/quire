"use client";

import { Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { messageOf } from "@/lib/api";
import { safeNext, useSession } from "@/lib/session";
import type { User } from "@/lib/types";

const input = "mt-1.5 h-11 w-full rounded-xl border bg-surface px-3.5 font-normal outline-none focus:border-primary focus:ring-3 focus:ring-primary/15";

/** Runs a sign-in or sign-up, then opens the page the person was on their way to. */
export function useEnter() {
  const router = useRouter();
  const next = useSearchParams().get("next");
  const setUser = useSession((s) => s.setUser);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function enter(ask: () => Promise<{ user: User }>) {
    setBusy(true);
    setError(null);
    try {
      const { user } = await ask();
      setUser(user);
      router.replace(safeNext(next, location.origin));
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
    }
  }
  return { enter, busy, error };
}

export function Field({ label, ...props }: { label: string } & React.ComponentProps<"input">) {
  return <label className="block font-medium">{label}<input required className={input} {...props} /></label>;
}

export function PasswordField({ hint, ...props }: { hint?: string } & React.ComponentProps<"input">) {
  const [shown, setShown] = useState(false);
  return (
    <div>
      <label htmlFor="password" className="font-medium">Password</label>
      <div className="relative">
        <input id="password" name="password" type={shown ? "text" : "password"} required aria-describedby={hint ? "password-hint" : undefined} className={`${input} pr-11`} {...props} />
        <button type="button" aria-label={shown ? "Hide password" : "Show password"} aria-pressed={shown} onClick={() => setShown(!shown)} className="absolute right-1.5 bottom-1 grid size-9 place-items-center rounded-lg text-subtle hover:text-foreground">
          {shown ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
      {hint && <p id="password-hint" className="mt-1.5 text-[13px] text-subtle">{hint}</p>}
    </div>
  );
}

export const FormError = ({ children }: { children: React.ReactNode }) => <p role="alert" className="rounded-xl bg-danger-soft px-3.5 py-2.5 font-medium text-danger">{children}</p>;

/** Goes to the other form, and keeps the page the person was on their way to. */
export function SwitchForm({ question, action, href }: { question: string; action: string; href: "/login" | "/signup" }) {
  const next = useSearchParams().get("next");
  return (
    <p className="mt-1 text-muted-foreground">
      {question} <Link href={next ? `${href}?next=${encodeURIComponent(next)}` : href} className="font-semibold text-primary-text hover:underline">{action}</Link>
    </p>
  );
}
