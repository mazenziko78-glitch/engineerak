import type { Metadata } from "next";
import { SoonView } from "@/components/soon/SoonView";

export const metadata: Metadata = {
  title: "Coming soon",
  description: "Engineering drawing, one step at a time. Leave your email and we'll tell you the day Engineerak opens.",
};

export default function Page() {
  return <SoonView />;
}
