import type { Metadata } from "next";
import { DrawingPage } from "@/components/drawing/DrawingPage";

export const metadata: Metadata = { title: "Drawing" };

export default function Page() {
  return <DrawingPage />;
}
