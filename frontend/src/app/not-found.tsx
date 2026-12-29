import Link from "next/link";
import { LogoMark } from "@/components/layout/logo";
import { buttonVariants } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center p-6 text-center">
      <div>
        <LogoMark className="mx-auto size-12" />
        <h1 className="mt-6 text-2xl font-bold tracking-tight">There is nothing at this address</h1>
        <Link href="/" className={buttonVariants({ className: "mt-6" })}>Go to your documents</Link>
      </div>
    </main>
  );
}
