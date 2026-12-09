import type { Metadata } from "next";
import { ContributePage } from "@/components/contribute/ContributePage";

export const metadata: Metadata = { title: "Send your sheets", description: "Send us your sheets (PDF) and drawings (images) and we'll turn them into step-by-step lessons." };

export default function Page() {
  return <ContributePage />;
}
