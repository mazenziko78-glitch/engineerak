"use client";
import { useCallback, useEffect, useState } from "react";
import { useI18n, type MessageKey } from "@/i18n";
import { getSupabase } from "@/lib/supabase";
import { Button } from "../ui/Button";
import { Notice, TextField } from "../ui/Field";

interface Stats { total: number; week: number; by_year: { k: string; n: number }[]; top_universities: { k: string; n: number }[]; by_source: { k: string; n: number }[]; daily: { day: string; n: number }[] }
interface Row { id: string; email: string; full_name: string | null; university: string | null; academic_year: string | null; locale: string; source: string | null; created_at: string }
const PAGE = 50;
const YEAR_KEY: Record<string, MessageKey> = { prep: "auth.year.prep", "1": "auth.year.1", "2": "auth.year.2", "3": "auth.year.3", "4": "auth.year.4" };
const COLS = "id,email,full_name,university,academic_year,locale,source,created_at";
const csvCell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;

/** The number for sponsors: totals, trend, who they are and where they came from. Only admins can read it (RLS). */
export function WaitlistAdmin() {
  const { t, locale } = useI18n();
  const [stats, setStats] = useState<Stats | null>(null);
  const [statsErr, setStatsErr] = useState(false);
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [rows, setRows] = useState<Row[]>([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);

  const loadStats = useCallback(() => {
    void getSupabase()?.rpc("admin_waitlist_stats").then(({ data, error }) => { if (error || !data) setStatsErr(true); else setStats(data as Stats); });
  }, []);
  useEffect(loadStats, [loadStats]);
  useEffect(() => { const h = setTimeout(() => setTerm(q), 300); return () => clearTimeout(h); }, [q]);

  const load = useCallback(async (pg: number, search: string) => {
    const sb = getSupabase();
    if (!sb) return setStatus("error");
    let query = sb.from("waitlist").select(COLS);
    const s = search.replace(/[%,()*\\]/g, " ").trim();
    if (s) query = query.or(`email.ilike.%${s}%,full_name.ilike.%${s}%,university.ilike.%${s}%`);
    const from = pg * PAGE;
    const { data, error } = await query.order("created_at", { ascending: false }).range(from, from + PAGE);
    if (error) return setStatus("error");
    const all = (data ?? []) as Row[];
    setRows((prev) => (pg === 0 ? all.slice(0, PAGE) : [...prev, ...all.slice(0, PAGE)]));
    setHasMore(all.length > PAGE); setPage(pg); setStatus("ok");
  }, []);
  useEffect(() => { setStatus("loading"); void load(0, term); }, [load, term]);

  async function remove(id: string) {
    await getSupabase()?.from("waitlist").delete().eq("id", id);
    setConfirm(null);
    await load(0, term);
    loadStats();
  }

  // Everything, in pages of 1000, as a CSV file the admin can open in Excel or Google Sheets.
  async function exportCsv() {
    const sb = getSupabase();
    if (!sb || busy) return;
    setBusy(true);
    const lines = ["email,name,university,academic_year,language,source,signed_up_at"];
    for (let from = 0; ; from += 1000) {
      const { data, error } = await sb.from("waitlist").select(COLS).order("created_at", { ascending: true }).range(from, from + 999);
      if (error) break;
      const batch = (data ?? []) as Row[];
      batch.forEach((r) => lines.push([r.email, r.full_name, r.university, r.academic_year, r.locale, r.source, r.created_at].map(csvCell).join(",")));
      if (batch.length < 1000) break;
    }
    const blob = new Blob(["\ufeff" + lines.join("\n")], { type: "text/csv;charset=utf-8" }); // BOM so Excel reads Arabic correctly
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = `engineerak-waitlist-${new Date().toISOString().slice(0, 10)}.csv`; a.click();
    URL.revokeObjectURL(url);
    setBusy(false);
  }

  const box = "space-y-3 border-2 border-fg bg-bg p-4";
  const h = "border-b-2 border-fg pb-2 text-h3";
  const list = (items: { k: string; n: number }[], label?: (k: string) => string) => (
    <ul className="space-y-1">{items.map((x) => (
      <li key={x.k} className="flex items-baseline justify-between gap-3"><span dir="auto">{label ? label(x.k) : x.k}</span><b dir="ltr">{x.n}</b></li>
    ))}</ul>
  );
  const max = Math.max(1, ...(stats?.daily ?? []).map((d) => d.n));

  return (
    <div className="space-y-6">
      {statsErr && <Notice>{t("admin.wl.statsError")}</Notice>}
      {stats && (
        <>
          <div className="grid grid-cols-2 gap-3">
            <div className="border-4 border-orange bg-bg p-4"><p className="text-display font-bold leading-none" dir="ltr">{stats.total}</p><p className="mt-2 text-muted">{t("admin.wl.total")}</p></div>
            <div className="border-2 border-fg bg-bg p-4"><p className="text-display font-bold leading-none" dir="ltr">{stats.week}</p><p className="mt-2 text-muted">{t("admin.wl.week")}</p></div>
          </div>
          <section className={box} aria-labelledby="wl-d"><h2 id="wl-d" className={h}>{t("admin.wl.daily")}</h2>
            <div className="flex h-32 items-end gap-1" role="img" aria-label={stats.daily.map((d) => `${d.day}: ${d.n}`).join(", ")}>
              {stats.daily.map((d) => (
                <div key={d.day} className="flex h-full flex-1 flex-col justify-end" title={`${d.day}: ${d.n}`}>
                  <div className={d.n ? "bg-orange" : "bg-faint"} style={{ height: `${Math.max(4, (d.n / max) * 100)}%` }} />
                </div>
              ))}
            </div>
            <p className="flex justify-between text-small text-muted" dir="ltr"><span>{stats.daily[0]?.day}</span><span>{stats.daily[stats.daily.length - 1]?.day}</span></p>
          </section>
          <div className="grid gap-4 lg:grid-cols-3">
            <section className={box}><h2 className={h}>{t("admin.wl.byYear")}</h2>{stats.by_year.length ? list(stats.by_year, (k) => (YEAR_KEY[k] ? t(YEAR_KEY[k]) : "?")) : <p className="text-muted">{t("admin.noData")}</p>}</section>
            <section className={box}><h2 className={h}>{t("admin.wl.topUni")}</h2>{stats.top_universities.length ? list(stats.top_universities) : <p className="text-muted">{t("admin.noData")}</p>}</section>
            <section className={box}><h2 className={h}>{t("admin.wl.bySource")}</h2>{stats.by_source.length ? list(stats.by_source, (k) => (k === "direct" ? t("admin.wl.direct") : k)) : <p className="text-muted">{t("admin.noData")}</p>}</section>
          </div>
        </>
      )}

      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0 flex-1"><TextField label={t("admin.wl.search")} type="search" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          <Button variant="secondary" onClick={exportCsv} aria-busy={busy}>{busy ? t("auth.loading") : t("admin.wl.export")}</Button>
        </div>
        {status === "loading" && <Notice dashed>{t("auth.loading")}</Notice>}
        {status === "error" && <Notice>{t("lib.error")}</Notice>}
        {status === "ok" && (rows.length === 0 ? <Notice dashed>{t("admin.empty")}</Notice> : (
          <ul className="border-2 border-fg bg-bg">
            {rows.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2 last:border-b-0">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold" dir="ltr">{r.email}</p>
                  <p className="text-small text-muted" dir="auto">
                    {[r.university, r.academic_year ? (YEAR_KEY[r.academic_year] ? t(YEAR_KEY[r.academic_year]) : r.academic_year) : null, r.source].filter(Boolean).join(" · ")}
                    {" · "}{new Date(r.created_at).toLocaleDateString(locale === "ar" ? "ar-EG" : "en-GB")}
                  </p>
                </div>
                {confirm === r.id ? <Button onClick={() => void remove(r.id)}>{t("admin.confirmDelete")}</Button> : <Button variant="secondary" onClick={() => setConfirm(r.id)}>{t("admin.delete")}</Button>}
              </li>
            ))}
          </ul>
        ))}
        {status === "ok" && hasMore && <Button variant="secondary" onClick={() => void load(page + 1, term)}>{t("lib.loadMore")}</Button>}
      </section>
    </div>
  );
}
