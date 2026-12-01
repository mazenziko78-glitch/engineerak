import type { Metadata } from "next";
import { SubjectPage } from "@/components/lessons/SubjectPage";

export const metadata: Metadata = { title: "Lessons" };

export default function Page() {
  return <SubjectPage />;
}
