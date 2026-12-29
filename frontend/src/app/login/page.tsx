import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "@/components/layout/login-form";
import { Logo } from "@/components/layout/logo";
import { PaperCanvas } from "@/components/scene/paper-canvas";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return (
    <main className="grid min-h-dvh bg-surface p-3 lg:grid-cols-[1.15fr_1fr]">
      <section className="ink-panel relative hidden overflow-hidden rounded-3xl p-12 lg:block">
        <PaperCanvas className="absolute inset-x-0 top-[34%] bottom-0 [mask-image:linear-gradient(to_bottom,transparent,#000_12%)]" />
        <div className="relative max-w-xl">
          <h1 className="text-6xl leading-[1.05] font-semibold tracking-[-0.04em]">One document.<br />Everyone on the same page.</h1>
          <p className="mt-6 max-w-md text-lg text-slate-300">Write it, bring it in from Word or Markdown, and share it with the people who need it.</p>
        </div>
      </section>
      <section className="flex flex-col justify-center px-4 py-10 sm:px-12">
        <div className="mx-auto w-full max-w-sm">
          <Logo />
          <Suspense><LoginForm /></Suspense>
        </div>
      </section>
    </main>
  );
}
