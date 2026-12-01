import type { Metadata } from "next";
import { LessonsView } from "@/components/lessons/LessonsView";

export const metadata: Metadata = { title: "Lessons", description: "Lessons that explain engineering drawing, linked to drawings and sheets." };

export default function Page() {
  return <LessonsView />;
}
