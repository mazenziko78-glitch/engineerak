"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useI18n } from "@/i18n";
import { useAuth } from "@/lib/auth";
import { diffKey, listSubjects, type Subject } from "@/lib/drawings";
import { listSheets, questionCounts, type SheetFilters, type SheetRow } from "@/lib/sheets";
import { getSupabase } from "@/lib/supabase";
import { Button } from "../ui/Button";
import { Chip } from "../ui/Chip";
import { Notice, SelectField, TextField } from "../ui/Field";

const EMPTY: SheetFilters = { subject: "", number: "", university: "", difficulty: "" };

/** Sheets list (5.6): filters, question count and the student's score on each card. */
export function SheetsView() {
  const { t, locale } = useI18n();
  const { user, configured } = useAuth();
  const [draft, setDraft] = useState<SheetFilters>(EMPTY);
  const [filters, setFilters] = useState<SheetFilters>(EMPTY);
  const [rows, setRows] = useState<SheetRow[]>([]);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [scores, setScores] = useState<Record<string, number>>({});
  const [hasMore, setHasMore] = useState(false);
  const [page, setPage] = useState(0);
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");
  const [more, setMore] = useState(false);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [open, setOpen] = useState(false);
  const reqId = useRef(0);

  useEffect(() => { void listSubjects().then(setSubjects).catch(() => undefined); }, []);
  useEffect(() => {
    const id = setTimeout(() => setFilters(draft), 300); // typing waits 300 ms
    return () => clearTimeout(id);
  }, [draft]);

  const load = useCallback(async (pg: number) => {
    const mine = ++reqId.current;
    if (pg === 0) setStatus("loading"); else setMore(true);
    try {
      const res = await listSheets(filters, pg);
      if (mine !== reqId.current) return;
      const c = await questionCounts(res.rows.map((r) => r.id));
      if (mine !== reqId.current) return;
      setRows((prev) => (pg === 0 ? res.rows : [...prev, ...res.rows]));
      setCounts((prev) => ({ ...prev, ...c }));
      setHasMore(res.hasMore); setPage(pg); setStatus("ok");
    } catch { if (mine === reqId.current) setStatus("error"); }
    finally { if (mine === reqId.current) setMore(false); }
  }, [filters]);
  useEffect(() => { void load(0); }, [load]);

  useEffect(() => {
    const sb = getSupabase();
    if (!sb || !user || !rows.length) return;
    let cancel = false;
    void (async () => {
      const { data } = await sb.from("progress").select("item_id,score").eq("item_type", "sheet").in("item_id", rows.map((r) => r.id));
      if (cancel) return;
      const m: Record<string, number> = {};
      (data ?? []).forEach((r: { item_id: string; score: number | null }) => { if (r.score != null) m[r.item_id] = Math.round(r.score); });
      setScores(m);
    })();
    return () => { cancel = true; };
  }, [user, rows]);

  const set = (k: keyof SheetFilters) => (e: { target: { value: string } }) => setDraft((d) => ({ ...d, [k]: e.target.value }));
  if (!configured) return <div className="mx-auto max-w-page px-4 py-10"><Notice dashed>{t("auth.error.notConfigured")}</Notice></div>;

  return (
    <div className="mx-auto max-w-page space-y-6 px-4 py-8">
      <h1 className="border-b-2 border-fg pb-3 text-h2 md:text-h1">{t("nav.sheets")}</h1>

      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="inline-flex min-h-11 items-center border-2 border-fg px-4 font-semibold md:hidden">{t("lib.filters")}</button>
      <div className={`${open ? "grid" : "hidden md:grid"} gap-4 sm:grid-cols-2 lg:grid-cols-4`}>
        <SelectField label={t("lib.subject")} value={draft.subject} onChange={set("subject")}>
          <option value="">{t("lib.all")}</option>
          {subjects.map((s) => <option key={s.id} value={s.id}>{locale === "ar" ? s.name_ar : s.name_en}</option>)}
        </SelectField>
        <TextField label={t("sheet.number")} dir="ltr" inputMode="numeric" value={draft.number} onChange={set("number")} />
        <TextField label={t("auth.university")} value={draft.university} onChange={set("university")} />
        <SelectField label={t("diff.label")} value={draft.difficulty} onChange={set("difficulty")}>
          <option value="">{t("lib.all")}</option>
          {Object.keys(diffKey).map((k) => <option key={k} value={k}>{t(diffKey[k])}</option>)}
        </SelectField>
      </div>

      {status === "loading" && (
        <div aria-busy="true" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => <div key={i} className="h-40 border-2 border-dashed border-muted" />)}
          <p className="sr-only" role="status">{t("auth.loading")}</p>
        </div>
      )}
      {status === "error" && <div className="space-y-3"><Notice>{t("lib.error")}</Notice><Button onClick={() => void load(0)}>{t("lib.retry")}</Button></div>}
      {status === "ok" && (
        <>
          {rows.length === 0 && <Notice dashed>{t("sheet.empty")}</Notice>}
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {rows.map((s) => (
              <li key={s.id}>
                <Link href={`/sheets/view/?s=${s.id}`} className="flex h-full flex-col gap-3 border-2 border-fg bg-bg p-4 hover:border-orange">
                  <h2 className="text-h3">{locale === "ar" && s.title_ar ? s.title_ar : s.title_en}</h2>
                  <div className="flex flex-wrap gap-2">
                    {s.sheet_number != null && <Chip variant="solid">#{s.sheet_number}</Chip>}
                    <Chip>{t(s.mode === "assignment" ? "sheet.mode.assignment" : "sheet.mode.practice")}</Chip>
                    <Chip>{diffKey[s.difficulty] ? t(diffKey[s.difficulty]) : s.difficulty}</Chip>
                  </div>
                  <p className="mt-auto flex flex-wrap items-center justify-between gap-2 text-small text-muted">
                    <span>{t("sheet.questions", { n: counts[s.id] ?? 0 })}</span>
                    {scores[s.id] != null && <Chip variant="solid">{t("sheet.score", { n: scores[s.id] })}</Chip>}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
          {hasMore && <div className="flex justify-center"><Button variant="secondary" onClick={() => void load(page + 1)} aria-busy={more}>{more ? t("auth.loading") : t("lib.loadMore")}</Button></div>}
        </>
      )}
    </div>
  );
}
