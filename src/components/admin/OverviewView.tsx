"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { useI18n } from "@/i18n";
import { getSupabase } from "@/lib/supabase";
import { Notice } from "../ui/Field";

interface Stats {
  users_total: number; users_week: number; waitlist_total?: number; active_week: number; open_requests: number; open_reports: number;
  top_drawings: { id: string; slug: string; title_en: string; view_count: number }[];
  top_sheets: { id: string; title_en: string; attempts: number }[];
  most_failed: { id: string; prompt_en: string; total: number; wrong: number }[];
}

/** Admin overview: the numbers come from the admin_stats() database function (admins only). */
export function OverviewView() {
  const { t } = useI18n();
  const [s, setS] = useState<Stats | null>(null);
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");

  useEffect(() => {
    const sb = getSupabase();
    if (!sb) { setStatus("error"); return; }
    void sb.rpc("admin_stats").then(({ data, error }) => {
      if (error || !data) return setStatus("error");
      setS(data as Stats); setStatus("ok");
    });
  }, []);

  if (status === "loading") return <Notice dashed>{t("auth.loading")}</Notice>;
  if (status === "error" || !s) return <Notice>{t("admin.statsError")}</Notice>;

  const cards: [string, number, string?][] = [
    ...(s.waitlist_total !== undefined ? [[t("admin.stat.waitlist"), s.waitlist_total, "/admin/waitlist/"] as [string, number, string]] : []),
    [t("admin.stat.users"), s.users_total], [t("admin.stat.newWeek"), s.users_week], [t("admin.stat.active"), s.active_week],
    [t("admin.stat.requests"), s.open_requests, "/admin/requests/"], [t("admin.stat.reports"), s.open_reports, "/admin/reports/"],
  ];
  const box = "space-y-2 border-2 border-fg bg-bg p-4";
  const h = "border-b-2 border-fg pb-2 text-h3";
  const none = <p className="text-muted">{t("admin.noData")}</p>;
  return (
    <div className="space-y-6">
      <ul className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
        {cards.map(([label, n, href]) => {
          const inner = (<><p className="text-h1 font-bold leading-none" dir="ltr">{n}</p><p className="mt-2 text-small text-muted">{label}</p></>);
          return <li key={label}>{href ? <Link href={href} className="block h-full border-2 border-fg bg-bg p-4 hover:border-orange">{inner}</Link> : <div className="h-full border-2 border-fg bg-bg p-4">{inner}</div>}</li>;
        })}
      </ul>
      <div className="grid gap-4 lg:grid-cols-3">
        <section className={box}><h2 className={h}>{t("admin.top.drawings")}</h2>
          {s.top_drawings.length === 0 ? none : <ol className="space-y-1">{s.top_drawings.map((d) => (
            <li key={d.id} className="flex items-baseline justify-between gap-3">
              <Link href={`/drawings/view/?d=${encodeURIComponent(d.slug)}`} className="text-link underline underline-offset-4">{d.title_en}</Link>
              <span className="shrink-0 text-small text-muted">{t("admin.views", { n: d.view_count })}</span>
            </li>))}</ol>}
        </section>
        <section className={box}><h2 className={h}>{t("admin.top.sheets")}</h2>
          {s.top_sheets.length === 0 ? none : <ol className="space-y-1">{s.top_sheets.map((x) => (
            <li key={x.id} className="flex items-baseline justify-between gap-3">
              <Link href={`/sheets/view/?s=${x.id}`} className="text-link underline underline-offset-4">{x.title_en}</Link>
              <span className="shrink-0 text-small text-muted">{t("admin.attempts", { n: x.attempts })}</span>
            </li>))}</ol>}
        </section>
        <section className={box}><h2 className={h}>{t("admin.top.failed")}</h2>
          {s.most_failed.length === 0 ? none : <ol className="space-y-2">{s.most_failed.map((q) => (
            <li key={q.id}><p className="line-clamp-2">{q.prompt_en}</p><p className="text-small text-muted">{t("admin.failedLine", { wrong: q.wrong, total: q.total })}</p></li>))}</ol>}
        </section>
      </div>
    </div>
  );
}
