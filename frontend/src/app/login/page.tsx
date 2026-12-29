import type { Metadata } from "next";
import { AuthPage } from "@/components/layout/auth-page";
import { LoginForm } from "@/components/layout/login-form";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage() {
  return <AuthPage><LoginForm /></AuthPage>;
}
