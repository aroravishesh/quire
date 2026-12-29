import { SessionGate } from "@/components/layout/session-gate";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <SessionGate>{children}</SessionGate>;
}
