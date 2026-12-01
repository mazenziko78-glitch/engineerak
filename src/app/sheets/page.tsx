import type { Metadata } from "next";
import { SheetsView } from "@/components/sheets/SheetsView";

export const metadata: Metadata = { title: "Sheets", description: "Solve engineering sheets and get instant feedback, including why a wrong answer is wrong." };

export default function Page() {
  return <SheetsView />;
}
