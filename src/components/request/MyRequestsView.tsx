"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useI18n, type MessageKey } from "@/i18n";
import { getSupabase } from "@/lib/supabase";
import { RequireAuth } from "../auth/RequireAuth";
import { Button, ButtonLink } from "../ui/Button";
import { Chip } from "../ui/Chip";
import { DashedCube } from "../ui/DashedCube";
import { Notice } from "../ui/Field";

interface Row {
  id: string; status: "received" | "in_progress" | "published" | "rejected";
  type: string | null; university: string | null; subject: string | null; reference: string | null; note: string | null;
  needed_by: string | null; image_paths: string[]; reject_reason: string | null; published_drawing_id: string | null; created_at: string;
}
const PAGE = 20;
const TYPE_KEYS: Record<string, MessageKey> = {
  geometric: "type.geometric", orthographic: "type.orthographic", isometric: "type.isometric",
  sections: "type.sections", missing_view: "type.missing_view", dimensioning: "type.dimensioning",
};

function List() {
  const { t, locale } = useI18n();
  const [rows, setRows] = useState<Row[]>([]);
  const [slugs, setSlugs] = useState<Record<string, string>>({});
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [hasMore, setHasMore] = useState(false);
  const [page, setPage] = useState(0);
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");

  const load = useCallback(async (pg: number) => {
    const sb = getSupabase();
    if (!sb) return setStatus("error");
    try {
      const from = pg * PAGE;
      const { data, error } = await sb.from("drawing_requests")
        .select("id,status,type,university,subject,reference,note,needed_by,image_paths,reject_reason,published_drawing_id,created_at")
        .order("created_at", { ascending: false }).range(from, from + PAGE);
      if (error) throw error;
      const all = (data ?? []) as Row[];
      const batch = all.slice(0, PAGE);
      // Photos are private: show short-lived signed links. Published requests link to their drawing.
      const firstPaths = batch.map((r) => r.image_paths?.[0]).filter(Boolean) as string[];
      const pubIds = batch.map((r) => r.published_drawing_id).filter(Boolean) as string[];
      const [signed, pubs] = await Promise.all([
        firstPaths.length ? sb.storage.from("requests").createSignedUrls(firstPaths, 3600) : Promise.resolve({ data: [] as { path: string | null; signedUrl: string }[] }),
        pubIds.length ? sb.from("drawings").select("id,slug").in("id", pubIds) : Promise.resolve({ data: [] as { id: string; slug: string }[] }),
      ]);
      setThumbs((m) => { const n = { ...m }; (signed.data ?? []).forEach((s) => { if (s.path && s.signedUrl) n[s.path] = s.signedUrl; }); return n; });
      setSlugs((m) => { const n = { ...m }; (pubs.data ?? []).forEach((d) => { n[d.id] = d.slug; }); return n; });
      setRows((prev) => (pg === 0 ? batch : [...prev, ...batch]));
      setHasMore(all.length > PAGE);
      setPage(pg);
      setStatus("ok");
    } catch { setStatus("error"); }
  }, []);
  useEffect(() => { void load(0); }, [load]);

  const wrap = (c: import("react").ReactNode) => (
    <div className="mx-auto max-w-2xl space-y-5 px-4 py-8">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-fg pb-3">
        <h1 className="text-h2 md:text-h1">{t("req.mine")}</h1>
        <ButtonLink href="/request/">{t("nav.request")}</ButtonLink>
      </div>
      {c}
    </div>
  );
  if (status === "loading") return wrap(<Notice dashed>{t("auth.loading")}</Notice>);
  if (status === "error") return wrap(<div className="space-y-3"><Notice>{t("lib.error")}</Notice><Button onClick={() => void load(0)}>{t("lib.retry")}</Button></div>);
  if (!rows.length) return wrap(<div className="flex flex-col items-center gap-3 border-2 border-dashed border-muted p-8 text-center"><DashedCube /><p className="text-muted">{t("req.emptyMine")}</p></div>);

  return wrap(
    <>
      <ul className="space-y-3">
        {rows.map((r) => {
          const thumb = r.image_paths?.[0] ? thumbs[r.image_paths[0]] : null;
          const slug = r.published_drawing_id ? slugs[r.published_drawing_id] : null;
          return (
            <li key={r.id} className="flex gap-3 border-2 border-fg bg-bg p-3">
              {thumb ? <img src={thumb} alt="" className="h-20 w-20 shrink-0 border-2 border-fg object-cover" /> : <span className="h-20 w-20 shrink-0 border-2 border-dashed border-muted" aria-hidden="true" />}
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Chip variant={r.status === "published" ? "solid" : "outline"}>{t(`req.status.${r.status}` as MessageKey)}</Chip>
                  {r.type && <span className="text-small text-muted">{TYPE_KEYS[r.type] ? t(TYPE_KEYS[r.type]) : r.type}</span>}
                </div>
                <p className="font-semibold" dir="auto">{[r.reference, r.subject, r.university].filter(Boolean).join(" · ") || "—"}</p>
                <p className="text-small text-muted">{new Date(r.created_at).toLocaleDateString(locale === "ar" ? "ar-EG" : "en-GB")}{r.needed_by ? ` · ${t("req.deadline").replace(/\s*\(.*\)/, "")}: ${r.needed_by}` : ""}</p>
                {r.status === "rejected" && r.reject_reason && <p className="border-s-4 border-orange ps-2 text-small"><b>{t("req.reason")}:</b> {r.reject_reason}</p>}
                {r.status === "published" && slug && <Link href={`/drawings/view/?d=${encodeURIComponent(slug)}`} className="inline-flex min-h-11 items-center text-link underline underline-offset-4">{t("req.openDrawing")}</Link>}
              </div>
            </li>
          );
        })}
      </ul>
      {hasMore && <div className="flex justify-center"><Button variant="secondary" onClick={() => void load(page + 1)}>{t("lib.loadMore")}</Button></div>}
    </>,
  );
}

export function MyRequestsView() {
  return <RequireAuth><List /></RequireAuth>;
}
