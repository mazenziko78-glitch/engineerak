import type { Metadata } from "next";
import { InfoPage } from "@/components/InfoPage";

export const metadata: Metadata = { title: "Privacy" };

export default function Page() {
  return <InfoPage titleKey="footer.privacy" bodyKey="page.privacy.body" />;
}
