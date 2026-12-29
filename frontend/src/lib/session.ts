import { create } from "zustand";
import type { User } from "./types";

/** Who is signed in. Filled by SessionGate, which wraps every page that needs it. */
export const useSession = create<{ user: User | null; setUser: (user: User | null) => void }>((set) => ({
  user: null,
  setUser: (user) => set({ user }),
}));

export const DEMO_PASSWORD = "quire-demo";
export const DEMO_ACCOUNTS = [
  { name: "Maya Chen", email: "maya@quire.demo", color: "#1a2670", note: "Owns two documents, shares one" },
  { name: "Arjun Rao", email: "arjun@quire.demo", color: "#0e8a5f", note: "Can edit Maya's launch plan" },
  { name: "Lena Fischer", email: "lena@quire.demo", color: "#8a2f6b", note: "Can comment on it, but not edit" },
];

/** Only paths on this site, so a crafted link cannot send someone elsewhere after signing in. */
export function safeNext(next: string | null, origin: string) {
  try {
    // Parsed the way a browser would, so odd characters cannot hide another address.
    const url = new URL(next ?? "/", origin);
    return url.origin === origin ? `${url.pathname}${url.search}` : "/";
  } catch {
    return "/";
  }
}
