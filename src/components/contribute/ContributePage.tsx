"use client";
import { useI18n } from "@/i18n";
import { ContributeForm } from "./ContributeForm";

export function ContributePage() {
  const { t } = useI18n();
  return (
    <div className="mx-auto max-w-2xl space-y-5 px-4 py-10">
      <h1 className="border-b-2 border-fg pb-3 text-h2 md:text-h1">{t("ct.title")}</h1>
      <p className="text-muted">{t("ct.intro")}</p>
      <ContributeForm />
    </div>
  );
}
