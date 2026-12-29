import { LibraryShell } from "@/components/layout/library-shell";

export default function LibraryLayout({ children }: { children: React.ReactNode }) {
  return <LibraryShell>{children}</LibraryShell>;
}
