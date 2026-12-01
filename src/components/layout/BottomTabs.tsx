"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useI18n } from "@/i18n";
import { tabNav } from "@/lib/nav";
import { Icon } from "../ui/Icon";
import { isActive } from "./Header";

/** Mobile bottom tab bar. The active tab gets the thick orange line. Labels stay at 14 px. */
export function BottomTabs() {
  const { t } = useI18n();
  const pathname = usePathname();
  return (
    <nav aria-label={t("a11y.tabs")} className="fixed inset-x-0 bottom-0 z-20 border-t-2 border-fg bg-bg pb-[env(safe-area-inset-bottom)] md:hidden">
      <ul className="grid grid-cols-5">
        {tabNav.map((item) => {
          const active = isActive(pathname, item.href);
          return (
            <li key={item.href}>
              <Link href={item.href} aria-current={active ? "page" : undefined} className={`flex min-h-14 flex-col items-center justify-center gap-0.5 border-t-4 text-small ${active ? "border-orange font-semibold text-fg" : "border-transparent text-muted"}`}>
                <Icon name={item.icon} className="h-5 w-5" />
                <span>{t(item.labelKey)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
