import type { Metadata } from "next";
import { RequestView } from "@/components/request/RequestView";

export const metadata: Metadata = { title: "Request a drawing", robots: { index: false } };

export default function Page() {
  return <RequestView />;
}
