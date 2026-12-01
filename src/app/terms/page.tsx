import type { Metadata } from "next";
import { InfoPage } from "@/components/InfoPage";

export const metadata: Metadata = { title: "Terms" };

export default function Page() {
  return <InfoPage titleKey="footer.terms" bodyKey="page.terms.body" />;
}
