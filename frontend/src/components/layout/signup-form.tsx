"use client";

import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { Field, FormError, PasswordField, SwitchForm, useEnter } from "./auth-fields";

export function SignupForm() {
  const { enter, busy, error } = useEnter();
  return (
    <>
      <h2 className="mt-8 text-3xl font-bold tracking-tight lg:mt-0">Create your account</h2>
      <SwitchForm question="Already have one?" action="Sign in" href="/login" />
      <form
        className="mt-7 space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          const data = new FormData(e.currentTarget);
          void enter(() => api.signup(String(data.get("name")), String(data.get("email")), String(data.get("password"))));
        }}
      >
        <Field label="Your name" name="name" autoComplete="name" maxLength={80} />
        <Field label="Email" name="email" type="email" autoComplete="username" />
        <PasswordField autoComplete="new-password" minLength={8} maxLength={72} hint="At least 8 characters" />
        {error && <FormError>{error}</FormError>}
        <Button type="submit" disabled={busy} className="h-11 w-full">{busy ? "Creating your account…" : "Create account"}</Button>
      </form>
    </>
  );
}
