import type { Metadata } from "next";
import { InfoPage } from "@/components/InfoPage";

export const metadata: Metadata = { title: "Terms" };

export default function Page() {
  return <InfoPage slug="terms" titleKey="footer.terms" fallbackKey="page.terms.body" />;
}
