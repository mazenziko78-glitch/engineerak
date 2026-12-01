import type { Metadata } from "next";
import { InfoPage } from "@/components/InfoPage";

export const metadata: Metadata = { title: "Contact" };

export default function Page() {
  return <InfoPage titleKey="footer.contact" bodyKey="page.contact.body" contact />;
}
