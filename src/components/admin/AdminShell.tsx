"use client";
import type { ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useI18n, type MessageKey } from "@/i18n";
import { RequireAuth } from "../auth/RequireAuth";

const NAV: { href: string; key: MessageKey }[] = [
  { href: "/admin/", key: "admin.nav.overview" },
  { href: "/admin/drawings/", key: "admin.nav.drawings" },
  { href: "/admin/sheets/", key: "admin.nav.sheets" },
  { href: "/admin/lessons/", key: "admin.nav.lessons" },
  { href: "/admin/subjects/", key: "admin.nav.subjects" },
  { href: "/admin/teachers/", key: "admin.nav.teachers" },
  { href: "/admin/partners/", key: "admin.nav.partners" },
  { href: "/admin/waitlist/", key: "admin.nav.waitlist" },
  { href: "/admin/codes/", key: "admin.nav.codes" },
  { href: "/admin/contributions/", key: "admin.nav.contributions" },
  { href: "/admin/requests/", key: "admin.nav.requests" },
  { href: "/admin/reports/", key: "admin.nav.reports" },
  { href: "/admin/users/", key: "admin.nav.users" },
  { href: "/admin/pages/", key: "admin.nav.pages" },
  { href: "/admin/settings/", key: "admin.nav.settings" },
];

/** Admin-only frame. RequireAuth is the UX guard; Row Level Security in the database is the real one. */
export function AdminShell({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const pathname = usePathname();
  return (
    <RequireAuth admin>
      <div className="mx-auto max-w-page space-y-6 px-4 py-6">
        <div className="space-y-3 border-b-2 border-fg pb-3">
          <h1 className="text-h2 md:text-h1">{t("admin.title")}</h1>
          <nav aria-label={t("admin.title")} className="flex flex-wrap gap-2">
            {NAV.map((n) => {
              const active = n.href === "/admin/" ? pathname === "/admin/" || pathname === "/admin" : pathname.startsWith(n.href.slice(0, -1));
              return (
                <Link key={n.href} href={n.href} aria-current={active ? "page" : undefined}
                  className={`inline-flex min-h-11 items-center border-b-4 px-3 font-semibold ${active ? "border-orange" : "border-transparent hover:border-line"}`}>
                  {t(n.key)}
                </Link>
              );
            })}
          </nav>
        </div>
        {children}
      </div>
    </RequireAuth>
  );
}
