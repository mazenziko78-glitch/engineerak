import type { Metadata } from "next";
import { SignUpView } from "@/components/auth/SignUpView";

export const metadata: Metadata = { title: "Sign up", robots: { index: false } };

export default function Page() {
  return <SignUpView />;
}
