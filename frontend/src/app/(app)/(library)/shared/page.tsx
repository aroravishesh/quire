import type { Metadata } from "next";
import { Library } from "@/components/documents/library";

export const metadata: Metadata = { title: "Shared with me" };

export default function Page() {
  return <Library view="shared" />;
}
