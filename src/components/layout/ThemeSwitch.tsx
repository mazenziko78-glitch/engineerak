"use client";
import { useI18n } from "@/i18n";
import { useTheme } from "@/lib/theme";
import { Icon } from "../ui/Icon";

export function ThemeSwitch() {
  const { t } = useI18n();
  const { theme, toggle } = useTheme();
  return (
    <button type="button" onClick={toggle} aria-label={theme === "dark" ? t("ui.themeToLight") : t("ui.themeToDark")} className="inline-flex h-11 w-11 items-center justify-center border-2 border-fg text-fg hover:bg-fg hover:text-bg">
      <Icon name={theme === "dark" ? "sun" : "moon"} />
    </button>
  );
}
