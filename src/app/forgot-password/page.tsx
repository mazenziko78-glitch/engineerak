import type { Metadata } from "next";
import { ForgotView } from "@/components/auth/ForgotView";

export const metadata: Metadata = { title: "Reset password", robots: { index: false } };

export default function Page() {
  return <ForgotView />;
}
