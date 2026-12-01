import type { Metadata } from "next";
import { LessonPage } from "@/components/lessons/LessonPage";

export const metadata: Metadata = { title: "Lesson", robots: { index: false } };

export default function Page() {
  return <LessonPage />;
}
