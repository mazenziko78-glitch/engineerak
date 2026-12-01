import type { Metadata } from "next";
import { SignInView } from "@/components/auth/SignInView";

export const metadata: Metadata = { title: "Sign in", robots: { index: false } };

export default function Page() {
  return <SignInView />;
}
