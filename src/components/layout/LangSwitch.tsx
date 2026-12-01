"use client";
import { useI18n } from "@/i18n";

/** Shows the OTHER language's name (EN page shows "عربي", AR page shows "EN"). */
export function LangSwitch() {
  const { t, locale, setLocale } = useI18n();
  return (
    <button type="button" onClick={() => setLocale(locale === "en" ? "ar" : "en")} aria-label={t("lang.switchLabel")} className="inline-flex h-11 min-w-11 items-center justify-center border-2 border-fg px-2 font-semibold text-fg hover:bg-fg hover:text-bg">
      <span lang={locale === "en" ? "ar" : "en"}>{t("lang.other")}</span>
    </button>
  );
}
