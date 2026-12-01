import type { Metadata } from "next";
import { SheetPage } from "@/components/sheets/SheetPage";

export const metadata: Metadata = { title: "Sheet", robots: { index: false } };

export default function Page() {
  return <SheetPage />;
}
