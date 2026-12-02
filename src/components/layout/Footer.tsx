"use client";
import Link from "next/link";
import { useI18n } from "@/i18n";
import { social } from "@/lib/nav";

export function Footer() {
  const { t } = useI18n();
  const links = [
    { href: "/teachers/", key: "footer.teachers" },
    { href: "/plans/", key: "footer.plans" },
    { href: "/about/", key: "footer.about" },
    { href: "/terms/", key: "footer.terms" },
    { href: "/privacy/", key: "footer.privacy" },
    { href: "/contact/", key: "footer.contact" },
  ] as const;
  return (
    <footer className="mt-16 border-t-2 border-fg bg-bg">
      <div className="mx-auto flex max-w-page flex-col gap-4 px-4 py-8 md:flex-row md:items-center md:justify-between">
        <ul className="flex flex-wrap gap-x-6 gap-y-1">
          {links.map((l) => (
            <li key={l.href}>
              <Link href={l.href} className="inline-flex min-h-11 items-center text-link underline underline-offset-4">{t(l.key)}</Link>
            </li>
          ))}
        </ul>
        <div className="flex flex-col gap-1 text-small text-muted md:items-end">
          {/* Handle shows as plain text until real social URLs are added in src/lib/nav.ts */}
          {social.instagram ? (
            <a href={social.instagram} className="text-link underline underline-offset-4">{t("footer.follow")}</a>
          ) : (
            <span dir="ltr">{t("footer.follow")}</span>
          )}
          <span>{t("footer.rights", { year: new Date().getFullYear() })}</span>
        </div>
      </div>
    </footer>
  );
}
