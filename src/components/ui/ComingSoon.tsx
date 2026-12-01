"use client";
import { useI18n, type MessageKey } from "@/i18n";
import { ButtonLink } from "./Button";
import { Chip } from "./Chip";
import { DashedCube } from "./DashedCube";

/** Placeholder for pages built in later phases. Dashed border = "coming soon" in the line language. */
export function ComingSoon({ titleKey }: { titleKey: MessageKey }) {
  const { t } = useI18n();
  return (
    <div className="mx-auto max-w-page px-4 py-10 md:py-16">
      <h1 className="mb-6 border-b-2 border-fg pb-3 text-h2 md:text-h1">{t(titleKey)}</h1>
      <div className="flex flex-col items-center gap-5 border-2 border-dashed border-muted bg-bg px-6 py-14 text-center">
        <DashedCube />
        <Chip>{t("soon.title")}</Chip>
        <p className="max-w-md text-muted">{t("soon.text")}</p>
        <ButtonLink href="/" variant="secondary">{t("soon.home")}</ButtonLink>
      </div>
    </div>
  );
}
