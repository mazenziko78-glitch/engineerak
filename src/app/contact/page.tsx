import type { Metadata } from "next";
import { InfoPage } from "@/components/InfoPage";

export const metadata: Metadata = { title: "Contact" };

export default function Page() {
  return <InfoPage slug="contact" titleKey="footer.contact" fallbackKey="page.contact.body" />;
}
