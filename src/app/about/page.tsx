import type { Metadata } from "next";
import { InfoPage } from "@/components/InfoPage";

export const metadata: Metadata = { title: "About" };

export default function Page() {
  return <InfoPage slug="about" titleKey="footer.about" fallbackKey="page.about.body" />;
}
