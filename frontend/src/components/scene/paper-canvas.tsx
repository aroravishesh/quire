"use client";

import { useEffect, useRef, useState } from "react";
import { SheetLines } from "@/components/layout/logo";
import { cn } from "@/lib/utils";

/** The 3D scene. It loads after the page does, and a flat drawing stands in if 3D is unavailable. */
export function PaperCanvas({ className, lift }: { className?: string; /** Moves the scene up, for panels with something over the bottom. */ lift?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");

  useEffect(() => {
    let stop: (() => void) | undefined;
    let gone = false;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    import("./paper-scene")
      .then(({ startPaperScene }) => {
        if (gone || !canvas.current) return;
        stop = startPaperScene(canvas.current, { still, lift });
        setState("ready");
      })
      .catch(() => { if (!gone) setState("failed"); });
    return () => { gone = true; stop?.(); };
  }, [lift]);

  return (
    <div aria-hidden className={cn("pointer-events-none", className)}>
      {state === "failed" ? <SheetLines className="ml-auto h-full" /> : <canvas ref={canvas} className={cn("absolute inset-0 size-full transition-opacity duration-1000", state === "ready" ? "opacity-100" : "opacity-0")} />}
    </div>
  );
}
