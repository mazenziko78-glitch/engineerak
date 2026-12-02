"use client";
import { useCallback, useEffect, useState } from "react";
import { useI18n } from "@/i18n";
import { getSupabase } from "@/lib/supabase";
import { Button } from "../ui/Button";
import { Notice, SelectField, TextField } from "../ui/Field";

interface Code { id: string; code: string; duration_days: number | null; expires_at: string | null; max_uses: number; uses: number; note: string | null; created_at: string }
const PAGE = 50;
/** ABCD1234EF56 -> ABCD-1234-EF56 */
const pretty = (c: string) => c.replace(/(.{4})(?=.)/g, "$1-");
const csvCell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;

function download(name: string, lines: string[]) {
  const blob = new Blob(["\ufeff" + lines.join("\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  URL.revokeObjectURL(url);
}

/** Activation codes: make them (the database creates the random codes), copy / download them, see which were used, delete. */
export function CodesAdmin() {
  const { t, locale } = useI18n();
  const [count, setCount] = useState("10");
  const [days, setDays] = useState("30");
  const [uses, setUses] = useState("1");
  const [expires, setExpires] = useState("");
  const [note, setNote] = useState("");
  const [made, setMade] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<"count" | "failed" | null>(null);
  const [copied, setCopied] = useState(false);

  const [filter, setFilter] = useState<"all" | "unused" | "used">("all");
  const [rows, setRows] = useState<Code[]>([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");
  const [confirm, setConfirm] = useState<string | null>(null);

  const load = useCallback(async (pg: number, f: typeof filter) => {
    const sb = getSupabase();
    if (!sb) return setStatus("error");
    let q = sb.from("activation_codes").select("id,code,duration_days,expires_at,max_uses,uses,note,created_at");
    if (f === "unused") q = q.eq("uses", 0);
    if (f === "used") q = q.gt("uses", 0);
    const from = pg * PAGE;
    const { data, error } = await q.order("created_at", { ascending: false }).range(from, from + PAGE);
    if (error) return setStatus("error");
    const all = (data ?? []) as Code[];
    setRows((prev) => (pg === 0 ? all.slice(0, PAGE) : [...prev, ...all.slice(0, PAGE)]));
    setHasMore(all.length > PAGE); setPage(pg); setStatus("ok");
  }, []);
  useEffect(() => { setStatus("loading"); void load(0, filter); }, [load, filter]);

  async function generate() {
    const sb = getSupabase();
    if (!sb || busy) return;
    const n = parseInt(count, 10);
    if (!Number.isFinite(n) || n < 1 || n > 500) return setErr("count");
    setErr(null); setBusy(true); setCopied(false);
    const { data, error } = await sb.rpc("admin_create_codes", {
      p_count: n, p_duration_days: days ? parseInt(days, 10) : null, p_max_uses: Math.max(1, parseInt(uses, 10) || 1),
      p_expires_at: expires ? new Date(`${expires}T23:59:59`).toISOString() : null, p_note: note.trim() || null,
    });
    setBusy(false);
    if (error || !Array.isArray(data)) return setErr("failed");
    setMade((data as { new_code: string }[]).map((r) => pretty(r.new_code)));
    await load(0, filter);
  }

  async function copyAll() {
    try { await navigator.clipboard.writeText(made.join("\n")); setCopied(true); } catch { /* ignore */ }
  }
  async function remove(id: string) {
    await getSupabase()?.from("activation_codes").delete().eq("id", id);
    setConfirm(null);
    await load(0, filter);
  }

  const box = "space-y-4 border-2 border-fg bg-bg p-4";
  const h = "border-b-2 border-fg pb-2 text-h3";
  const date = (iso: string) => new Date(iso).toLocaleDateString(locale === "ar" ? "ar-EG" : "en-GB");
  return (
    <div className="max-w-4xl space-y-6">
      <section className={box}>
        <h2 className={h}>{t("admin.codes.generate")}</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label={t("admin.codes.count")} dir="ltr" inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value)} error={err === "count" ? t("auth.error.required") : null} />
          <SelectField label={t("admin.codes.days")} value={days} onChange={(e) => setDays(e.target.value)}>
            {["30", "90", "180", "365"].map((d) => <option key={d} value={d}>{t("admin.codes.daysLine", { n: d })}</option>)}
            <option value="">{t("admin.codes.forever")}</option>
          </SelectField>
          <TextField label={t("admin.codes.uses")} dir="ltr" inputMode="numeric" value={uses} onChange={(e) => setUses(e.target.value)} />
          <TextField label={t("admin.codes.expires")} type="date" dir="ltr" value={expires} onChange={(e) => setExpires(e.target.value)} />
        </div>
        <TextField label={t("admin.codes.note")} value={note} onChange={(e) => setNote(e.target.value)} />
        {err === "failed" && <Notice>{t("admin.codes.error")}</Notice>}
        <Button onClick={generate} aria-busy={busy}>{busy ? t("auth.loading") : t("admin.codes.generate")}</Button>

        {made.length > 0 && (
          <div className="space-y-3 border-4 border-orange p-3" role="status">
            <h3 className="font-bold">{t("admin.codes.new")} ({made.length})</h3>
            <ol className="max-h-64 overflow-y-auto font-mono" dir="ltr">{made.map((c) => <li key={c}>{c}</li>)}</ol>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={copyAll}>{copied ? t("admin.codes.copied") : t("admin.codes.copy")}</Button>
              <Button variant="secondary" onClick={() => download(`engineerak-codes-${new Date().toISOString().slice(0, 10)}.csv`, ["code,premium_days,uses_per_code,note", ...made.map((c) => [c, days || "forever", uses, note].map(csvCell).join(","))])}>{t("admin.wl.export")}</Button>
            </div>
          </div>
        )}
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-h3">{t("admin.codes.list")}</h2>
          <div className="flex gap-2">
            {(["all", "unused", "used"] as const).map((f) => (
              <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}
                className={`inline-flex min-h-11 items-center border-2 border-fg px-3 font-semibold ${filter === f ? "bg-fg text-bg" : "bg-bg"}`}>
                {t(f === "all" ? "admin.codes.all" : f === "unused" ? "admin.codes.unused" : "admin.codes.usedFilter")}
              </button>
            ))}
          </div>
        </div>
        {status === "loading" && <Notice dashed>{t("auth.loading")}</Notice>}
        {status === "error" && <Notice>{t("admin.codes.error")}</Notice>}
        {status === "ok" && (rows.length === 0 ? <Notice dashed>{t("admin.empty")}</Notice> : (
          <ul className="border-2 border-fg bg-bg">
            {rows.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2 last:border-b-0">
                <div className="min-w-0 flex-1">
                  <p className="font-mono font-bold" dir="ltr">{pretty(c.code)}</p>
                  <p className="text-small text-muted" dir="auto">
                    {c.duration_days ? t("admin.codes.daysLine", { n: c.duration_days }) : t("admin.codes.forever")} · {t("admin.codes.usesLine", { uses: c.uses, max: c.max_uses })}
                    {c.expires_at ? ` · ${t("admin.codes.expiresLine", { date: date(c.expires_at) })}` : ""}{c.note ? ` · ${c.note}` : ""}
                  </p>
                </div>
                {confirm === c.id ? <Button onClick={() => void remove(c.id)}>{t("admin.confirmDelete")}</Button> : <Button variant="secondary" onClick={() => setConfirm(c.id)}>{t("admin.delete")}</Button>}
              </li>
            ))}
          </ul>
        ))}
        {status === "ok" && hasMore && <Button variant="secondary" onClick={() => void load(page + 1, filter)}>{t("lib.loadMore")}</Button>}
      </section>
    </div>
  );
}
