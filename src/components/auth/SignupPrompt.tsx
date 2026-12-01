"use client";
import { useI18n } from "@/i18n";
import { ButtonLink } from "../ui/Button";
import { DashedCube } from "../ui/DashedCube";

/** Shown to guests after the free steps / first question (used by the viewer and sheets in later phases). */
export function SignupPrompt({ message }: { message?: string }) {
  const { t } = useI18n();
  return (
    <div className="flex flex-col items-center gap-4 border-2 border-dashed border-muted bg-bg p-6 text-center">
      <DashedCube className="h-16 w-16" />
      <p className="text-h3 font-semibold">{message ?? t("guest.prompt")}</p>
      <div className="flex flex-wrap justify-center gap-3">
        <ButtonLink href="/signup/">{t("auth.signup")}</ButtonLink>
        <ButtonLink href="/signin/" variant="secondary">{t("guest.haveAccount")}</ButtonLink>
      </div>
    </div>
  );
}
