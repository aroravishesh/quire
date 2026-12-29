import { Suspense } from "react";
import { PaperCanvas } from "@/components/scene/paper-canvas";
import { Logo } from "./logo";

/** The frame around signing in and signing up. */
export function AuthPage({ children }: { children: React.ReactNode }) {
  return (
    <main className="grid min-h-dvh bg-surface p-3 lg:grid-cols-[1.15fr_1fr]">
      <section className="ink-panel @container relative hidden overflow-hidden rounded-3xl p-12 lg:flex lg:flex-col">
        {/* The panel is dark in both themes, so the logo wears its dark colours here. */}
        <div data-theme="dark" className="relative"><Logo /></div>
        <div className="relative mt-[clamp(1rem,3.5vh,2rem)]">
          {/* Sized from the panel's own width, so the second line always fits on one line. */}
          <h1 className="text-[min(calc((100cqw-6rem)/12.6),6.5vh,3.75rem)] leading-[1.08] font-semibold tracking-[-0.04em] whitespace-nowrap">One document.<br />Everyone on the same page.</h1>
          <p className="mt-3 text-base text-slate-300 xl:text-lg">Write, import and share with the people who need it.</p>
        </div>
        {/* Takes the room the words leave, so the two never overlap. */}
        <PaperCanvas className="relative -mx-12 -mb-12 min-h-0 flex-1 [mask-image:linear-gradient(to_bottom,transparent,#000_8%)]" />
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
