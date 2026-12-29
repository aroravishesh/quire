import type { Metadata } from "next";
import { Library } from "@/components/documents/library";

export const metadata: Metadata = { title: "Starred" };

export default function Page() {
  return <Library view="starred" />;
}
