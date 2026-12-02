import type { Metadata } from "next";
import { PlansView } from "@/components/plans/PlansView";

export const metadata: Metadata = { title: "Plans", description: "Free and Premium plans on Engineerak. Activate a Premium code." };

export default function Page() {
  return <PlansView />;
}
