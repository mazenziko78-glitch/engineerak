import type { Metadata } from "next";
import { PhoneView } from "@/components/phone/PhoneView";

export const metadata: Metadata = { title: "Phone number", robots: { index: false } };

export default function Page() {
  return <PhoneView />;
}
