"use client";
import Link from "next/link";
import { useI18n } from "@/i18n";
import { useContact } from "@/lib/contact";

export function Footer() {
  const { t } = useI18n();
  const contact = useContact();
  const social = [["Instagram", contact.instagram], ["Facebook", contact.facebook], ["TikTok", contact.tiktok]].filter(([, u]) => u);
  const links = [
    { href: "/teachers/", key: "footer.teachers" },
    { href: "/contribute/", key: "footer.contribute" },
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
          <span dir="ltr">{t("footer.followHandle", { handle: contact.handle })}</span>
          {social.length > 0 && (
            <span className="flex flex-wrap gap-x-4">{social.map(([name, url]) => (
              <a key={name} href={url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-link underline underline-offset-4">{name}</a>
            ))}</span>
          )}
          <span>{t("footer.rights", { year: new Date().getFullYear() })}</span>
        </div>
      </div>
    </footer>
  );
}
