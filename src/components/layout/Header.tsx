"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useI18n } from "@/i18n";
import { mainNav } from "@/lib/nav";
import { Logo } from "../Logo";
import { AccountMenu } from "./AccountMenu";
import { LangSwitch } from "./LangSwitch";
import { ThemeSwitch } from "./ThemeSwitch";

export function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href);
}

export function Header() {
  const { t } = useI18n();
  const pathname = usePathname();
  return (
    <header className="sticky top-0 z-20 border-b-2 border-fg bg-bg">
      <div className="mx-auto flex max-w-page items-center justify-between gap-3 px-4 py-2">
        <Link href="/" aria-label={t("site.name")} className="shrink-0">
          <Logo layout="inline" size="sm" />
        </Link>

        <nav aria-label={t("a11y.mainNav")} className="hidden items-stretch gap-6 md:flex">
          {mainNav.map((item) => {
            const active = isActive(pathname, item.href);
            return (
              <Link key={item.href} href={item.href} aria-current={active ? "page" : undefined} className={`flex min-h-11 items-center border-b-4 font-semibold ${active ? "border-orange" : "border-transparent hover:border-line"}`}>
                {t(item.labelKey)}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2">
          <LangSwitch />
          <ThemeSwitch />
          <AccountMenu />
        </div>
      </div>
    </header>
  );
}
