"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { api, ApiError, messageOf } from "@/lib/api";
import { useSession } from "@/lib/session";
import { LogoMark } from "./logo";

const QUIET_RETRIES = 5;

/** Shows its children once we know who is signed in; sends everyone else to the sign-in page. */
export function SessionGate({ children }: { children: React.ReactNode }) {
  const { user, setUser } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (user) return;
    let current = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    api.me().then(
      ({ user }) => { if (current) setUser(user); },
      (e) => {
        if (!current) return;
        if (e instanceof ApiError && e.status === 401) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
        // The server may still be starting; ask again a few times before saying anything.
        else if (attempt < QUIET_RETRIES) timer = setTimeout(() => setAttempt(attempt + 1), 1500);
        else setError(messageOf(e));
      },
    );
    return () => { current = false; clearTimeout(timer); };
  }, [user, setUser, router, pathname, attempt]);

  // Signing in as someone else in another tab changes who this tab acts as, so it must not keep showing the first person.
  useEffect(() => {
    if (!user) return;
    const check = () => api.me().then(
      (now) => { if (now.user.id !== user.id) location.reload(); },
      (e) => { if (e instanceof ApiError && e.status === 401 && !pathname.startsWith("/d/")) setUser(null); },
    );
    window.addEventListener("focus", check);
    return () => window.removeEventListener("focus", check);
  }, [user, setUser, pathname]);

  if (user) return children;
  return (
    <div className="grid min-h-dvh place-items-center p-6 text-center">
      {error ? (
        <div className="space-y-4">
          <p className="text-muted-foreground">{error}</p>
          <Button onClick={() => { setError(null); setAttempt(0); }}>Try again</Button>
        </div>
      ) : (
        <LogoMark className="size-10 animate-pulse" />
      )}
    </div>
  );
}
