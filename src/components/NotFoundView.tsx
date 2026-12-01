"use client";
import { useI18n } from "@/i18n";
import { ButtonLink } from "./ui/Button";
import { DashedCube } from "./ui/DashedCube";

/** 404 in the brand voice (5.11). */
export function NotFoundView() {
  const { t } = useI18n();
  return (
    <div className="mx-auto flex max-w-page flex-col items-center gap-5 px-4 py-16 text-center">
      <DashedCube className="h-32 w-32" />
      <h1 className="text-h1">{t("notfound.title")}</h1>
      <p className="max-w-md text-muted">{t("notfound.text")}</p>
      <ButtonLink href="/">{t("notfound.home")}</ButtonLink>
    </div>
  );
}
