import type { Metadata } from "next";
import { AuthPage } from "@/components/layout/auth-page";
import { SignupForm } from "@/components/layout/signup-form";

export const metadata: Metadata = { title: "Create an account" };

export default function SignupPage() {
  return <AuthPage><SignupForm /></AuthPage>;
}
