import type { Metadata } from "next";
import { ResetView } from "@/components/auth/ResetView";

export const metadata: Metadata = { title: "New password", robots: { index: false } };

export default function Page() {
  return <ResetView />;
}
