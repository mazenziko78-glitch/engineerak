"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useI18n } from "@/i18n";
import { getSupabase } from "@/lib/supabase";
import { Button } from "../ui/Button";
import { Chip } from "../ui/Chip";
import { Notice } from "../ui/Field";

interface Rep {
  id: string; item_type: string; item_id: string; step_or_question: string | null; message: string; status: "open" | "resolved"; created_at: string;
  user: { full_name: string } | { full_name: string }[] | null;
}
const PAGE = 20;

/** "Report a mistake" submissions, with a link to the exact step / question. */
export function ReportsAdmin() {
  const { t, locale } = useI18n();
  const [filter, setFilter] = useState<"open" | "resolved">("open");
  const [rows, setRows] = useState<Rep[]>([]);
  const [links, setLinks] = useState<Record<string, string>>({});
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");

  const load = useCallback(async (pg: number, f: "open" | "resolved") => {
    const sb = getSupabase();
    if (!sb) return setStatus("error");
    const from = pg * PAGE;
    const { data, error } = await sb.from("reports").select("id,item_type,item_id,step_or_question,message,status,created_at,user:profiles(full_name)")
      .eq("status", f).order("created_at", { ascending: false }).range(from, from + PAGE);
    if (error) return setStatus("error");
    const all = (data ?? []) as unknown as Rep[];
    const batch = all.slice(0, PAGE);
    // Work out where each report should link to.
    const ids = (type: string) => batch.filter((r) => r.item_type === type).map((r) => r.item_id);
    const [dr, qs] = await Promise.all([
      ids("drawing").length ? sb.from("drawings").select("id,slug").in("id", ids("drawing")) : Promise.resolve({ data: [] as { id: string; slug: string }[] }),
      ids("question").length ? sb.from("questions").select("id,sheet_id").in("id", ids("question")) : Promise.resolve({ data: [] as { id: string; sheet_id: string }[] }),
    ]);
    const slug = new Map((dr.data ?? []).map((d) => [d.id, d.slug]));
    const sheet = new Map((qs.data ?? []).map((q) => [q.id, q.sheet_id]));
    const m: Record<string, string> = {};
    batch.forEach((r) => {
      const n = (r.step_or_question ?? "").match(/\d+/)?.[0];
      if (r.item_type === "drawing" && slug.get(r.item_id)) m[r.id] = `/drawings/view/?d=${encodeURIComponent(slug.get(r.item_id)!)}${n ? `&step=${n}` : ""}`;
      else if (r.item_type === "lesson") m[r.id] = `/lessons/view/?l=${r.item_id}`;
      else if (r.item_type === "sheet") m[r.id] = `/sheets/view/?s=${r.item_id}`;
      else if (r.item_type === "question" && sheet.get(r.item_id)) m[r.id] = `/sheets/view/?s=${sheet.get(r.item_id)}`;
    });
    setLinks((x) => ({ ...x, ...m }));
    setRows((prev) => (pg === 0 ? batch : [...prev, ...batch]));
    setHasMore(all.length > PAGE); setPage(pg); setStatus("ok");
  }, []);
  useEffect(() => { setStatus("loading"); void load(0, filter); }, [load, filter]);

  async function toggle(r: Rep) {
    await getSupabase()?.from("reports").update({ status: r.status === "open" ? "resolved" : "open" }).eq("id", r.id);
    await load(0, filter);
  }

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        {(["open", "resolved"] as const).map((f) => (
          <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}
            className={`inline-flex min-h-11 items-center border-2 border-fg px-4 font-semibold ${filter === f ? "bg-fg text-bg" : "bg-bg"}`}>{t(f === "open" ? "admin.rep.open" : "admin.rep.resolved")}</button>
        ))}
      </div>
      {status === "loading" && <Notice dashed>{t("auth.loading")}</Notice>}
      {status === "error" && <Notice>{t("lib.error")}</Notice>}
      {status === "ok" && (rows.length === 0 ? <Notice dashed>{t("admin.empty")}</Notice> : (
        <ul className="space-y-3">
          {rows.map((r) => (
            <li key={r.id} className="space-y-2 border-2 border-fg bg-bg p-4">
              <div className="flex flex-wrap items-center gap-2">
                <Chip>{r.item_type}</Chip>
                {r.step_or_question && <Chip variant="solid">{r.step_or_question}</Chip>}
                <span className="text-small text-muted">{(Array.isArray(r.user) ? r.user[0] : r.user)?.full_name ?? "?"} · {new Date(r.created_at).toLocaleString(locale === "ar" ? "ar-EG" : "en-GB")}</span>
              </div>
              <p dir="auto">{r.message}</p>
              <div className="flex flex-wrap items-center gap-3">
                {links[r.id] && <Link href={links[r.id]} className="inline-flex min-h-11 items-center text-link underline underline-offset-4">{t("admin.rep.go")}</Link>}
                <Button variant="secondary" onClick={() => void toggle(r)}>{r.status === "open" ? t("admin.rep.resolve") : t("admin.rep.reopen")}</Button>
              </div>
            </li>
          ))}
        </ul>
      ))}
      {status === "ok" && hasMore && <Button variant="secondary" onClick={() => void load(page + 1, filter)}>{t("lib.loadMore")}</Button>}
    </div>
  );
}
