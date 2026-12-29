import { Suspense } from "react";
import { PaperCanvas } from "@/components/scene/paper-canvas";
import { Logo } from "./logo";

/** The frame around signing in and signing up. */
export function AuthPage({ children }: { children: React.ReactNode }) {
  return (
    <main className="grid min-h-dvh bg-surface p-3 lg:grid-cols-[1.15fr_1fr]">
      <section className="ink-panel relative hidden overflow-hidden rounded-3xl p-12 lg:block">
        <PaperCanvas className="absolute inset-x-0 top-[40%] bottom-0 [mask-image:linear-gradient(to_bottom,transparent,#000_12%)]" />
        {/* The panel is dark in both themes, so the logo wears its dark colours here. */}
        <div data-theme="dark" className="relative"><Logo /></div>
        <div className="relative mt-10 max-w-xl">
          <h1 className="text-6xl leading-[1.05] font-semibold tracking-[-0.04em]">One document.<br />Everyone on the same page.</h1>
          <p className="mt-6 max-w-md text-lg text-slate-300">Write it, bring it in from Word or Markdown, and share it with the people who need it.</p>
        </div>
      </section>
      <section className="flex flex-col justify-center px-4 py-8 sm:px-12">
        <div className="mx-auto w-full max-w-sm">
          <div className="lg:hidden"><Logo /></div>
          <Suspense>{children}</Suspense>
        </div>
      </section>
    </main>
  );
}
