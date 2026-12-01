import type { Metadata } from "next";
import { MyRequestsView } from "@/components/request/MyRequestsView";

export const metadata: Metadata = { title: "My requests", robots: { index: false } };

export default function Page() {
  return <MyRequestsView />;
}
