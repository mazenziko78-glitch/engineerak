"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useI18n } from "@/i18n";
import { useAuth } from "@/lib/auth";
import { diffKey, listDrawings, listSubjects, typeKey, type DrawingCard, type ListParams, type Subject } from "@/lib/drawings";
import { getSupabase } from "@/lib/supabase";
import { Button } from "../ui/Button";
import { Chip } from "../ui/Chip";
import { DashedCube } from "../ui/DashedCube";
import { Notice, SelectField, TextField } from "../ui/Field";
import { DrawingCardView } from "./DrawingCardView";

type Filters = Omit<ListParams, "page">;
const EMPTY: Filters = { q: "", type: "", difficulty: "", subject: "", sheet: "", university: "", sort: "newest" };

function RequestCard() {
  const { t } = useI18n();
  return (
    <Link href="/request/" className="flex min-h-48 flex-col items-center justify-center gap-3 border-2 border-dashed border-muted bg-bg p-6 text-center hover:border-orange">
      <DashedCube className="h-14 w-14" />
      <span className="text-h3 font-semibold">{t("lib.requestTitle")}</span>
      <Chip variant="solid">{t("lib.requestCta")}</Chip>
    </Link>
  );
}

/** Drawing library (5.4): search, filters, sort, 20 per page, progress marks, request card. */
export function DrawingsView() {
  const { t, locale } = useI18n();
  const { user, configured } = useAuth();
  const [filters, setFilters] = useState<Filters>(EMPTY);
  const [qInput, setQInput] = useState("");
  const [rows, setRows] = useState<DrawingCard[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [page, setPage] = useState(0);
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");
  const [more, setMore] = useState(false);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [progress, setProgress] = useState<Record<string, string>>({});
  const [open, setOpen] = useState(false);
  const reqId = useRef(0);

  useEffect(() => { void listSubjects().then(setSubjects).catch(() => undefined); }, []);
  // Search waits 300 ms after typing stops.
  useEffect(() => {
    const id = setTimeout(() => setFilters((f) => (f.q === qInput ? f : { ...f, q: qInput })), 300);
    return () => clearTimeout(id);
  }, [qInput]);

  const load = useCallback(async (pg: number) => {
    const mine = ++reqId.current; // ignore answers from older requests
    if (pg === 0) setStatus("loading"); else setMore(true);
    try {
      const res = await listDrawings({ ...filters, page: pg });
      if (mine !== reqId.current) return;
      setRows((prev) => (pg === 0 ? res.rows : [...prev, ...res.rows]));
      setHasMore(res.hasMore);
      setPage(pg);
      setStatus("ok");
    } catch { if (mine === reqId.current) setStatus("error"); }
    finally { if (mine === reqId.current) setMore(false); }
  }, [filters]);
  useEffect(() => { void load(0); }, [load]);

  // Progress marks for signed-in students (RLS returns only their own rows).
  useEffect(() => {
    const sb = getSupabase();
    if (!sb || !user || !rows.length) return;
    let cancel = false;
    void (async () => {
      const { data } = await sb.from("progress").select("item_id,status").eq("item_type", "drawing").in("item_id", rows.map((r) => r.id));
      if (cancel) return;
      const m: Record<string, string> = {};
      (data ?? []).forEach((r: { item_id: string; status: string }) => { m[r.item_id] = r.status; });
      setProgress(m);
    })();
    return () => { cancel = true; };
  }, [user, rows]);

  const set = <K extends keyof Filters>(k: K) => (e: { target: { value: string } }) => setFilters((f) => ({ ...f, [k]: e.target.value as Filters[K] }));

  if (!configured) return <div className="mx-auto max-w-page px-4 py-10"><Notice dashed>{t("auth.error.notConfigured")}</Notice></div>;

  return (
    <div className="mx-auto max-w-page space-y-6 px-4 py-8">
      <h1 className="border-b-2 border-fg pb-3 text-h2 md:text-h1">{t("nav.drawings")}</h1>

      <TextField label={t("lib.search")} type="search" value={qInput} onChange={(e) => setQInput(e.target.value)} />
      <button type="button" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="inline-flex min-h-11 items-center border-2 border-fg px-4 font-semibold md:hidden">{t("lib.filters")}</button>
      <div className={`${open ? "grid" : "hidden md:grid"} gap-4 sm:grid-cols-2 lg:grid-cols-3`}>
        <SelectField label={t("lib.type")} value={filters.type} onChange={set("type")}>
          <option value="">{t("lib.all")}</option>
          {Object.keys(typeKey).map((k) => <option key={k} value={k}>{t(typeKey[k])}</option>)}
        </SelectField>
        <SelectField label={t("diff.label")} value={filters.difficulty} onChange={set("difficulty")}>
          <option value="">{t("lib.all")}</option>
          {Object.keys(diffKey).map((k) => <option key={k} value={k}>{t(diffKey[k])}</option>)}
        </SelectField>
        <SelectField label={t("lib.subject")} value={filters.subject} onChange={set("subject")}>
          <option value="">{t("lib.all")}</option>
          {subjects.map((s) => <option key={s.id} value={s.id}>{locale === "ar" ? s.name_ar : s.name_en}</option>)}
        </SelectField>
        <TextField label={t("lib.sheetCode")} dir="ltr" value={filters.sheet} onChange={set("sheet")} />
        <TextField label={t("auth.university")} value={filters.university} onChange={set("university")} />
        <SelectField label={t("lib.sort")} value={filters.sort} onChange={set("sort")}>
          <option value="newest">{t("sort.newest")}</option>
          <option value="views">{t("sort.views")}</option>
          <option value="easiest">{t("sort.easiest")}</option>
        </SelectField>
      </div>

      {status === "loading" && (
        <div aria-busy="true" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => <div key={i} className="h-72 border-2 border-dashed border-muted" />)}
          <p className="sr-only" role="status">{t("auth.loading")}</p>
        </div>
      )}
      {status === "error" && (
        <div className="space-y-3"><Notice>{t("lib.error")}</Notice><Button onClick={() => void load(0)}>{t("lib.retry")}</Button></div>
      )}
      {status === "ok" && (
        <>
          {rows.length === 0 && <Notice dashed>{t("lib.empty")}</Notice>}
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {rows.map((c) => <li key={c.id}><DrawingCardView card={c} status={progress[c.id]} /></li>)}
            {!hasMore && <li><RequestCard /></li>}
          </ul>
          {hasMore && <div className="flex justify-center"><Button variant="secondary" onClick={() => void load(page + 1)} aria-busy={more}>{more ? t("auth.loading") : t("lib.loadMore")}</Button></div>}
        </>
      )}
    </div>
  );
}
