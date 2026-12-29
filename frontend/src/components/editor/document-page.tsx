"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LogoMark } from "@/components/layout/logo";
import { Button, buttonVariants } from "@/components/ui/button";
import { api, ApiError, messageOf } from "@/lib/api";
import type { FullDocument } from "@/lib/types";
import { Workspace } from "./workspace";

export function DocumentPage({ id }: { id: string }) {
  const [document, setDocument] = useState<FullDocument | null>(null);
  const [error, setError] = useState<{ message: string; canRetry: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    api.get(id).then(
      (r) => { if (current) setDocument(r.document); },
      (e) => { if (current) setError({ message: messageOf(e), canRetry: !(e instanceof ApiError) || e.status === 0 || e.status >= 500 }); },
    );
    return () => { current = false; };
  }, [id, attempt]);

  if (document) return <Workspace initial={document} />;
  return (
    <main className="grid min-h-dvh place-items-center p-6 text-center">
      {error ? (
        <div className="max-w-sm">
          <LogoMark className="mx-auto size-12" />
          <h1 className="mt-6 text-2xl font-bold tracking-tight">We cannot open this document</h1>
          <p className="mt-2 text-muted-foreground">{error.message}</p>
          <div className="mt-6 flex justify-center gap-2">
            {error.canRetry && <Button onClick={() => { setError(null); setAttempt(attempt + 1); }}>Try again</Button>}
            <Link href="/" className={buttonVariants({ variant: "secondary" })}>Go to your documents</Link>
          </div>
        </div>
      ) : (
        <LogoMark className="size-10 animate-pulse" />
      )}
    </main>
  );
}
