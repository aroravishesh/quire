import type { Metadata } from "next";
import { Library } from "@/components/documents/library";

export const metadata: Metadata = { title: "All documents" };

export default function Page() {
  return <Library view="all" />;
}
