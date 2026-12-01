import type { Metadata } from "next";
import { DrawingsView } from "@/components/drawing/DrawingsView";

export const metadata: Metadata = { title: "Drawings", description: "Browse engineering drawings and follow each one step by step." };

export default function Page() {
  return <DrawingsView />;
}
