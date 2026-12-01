"use client";
import { useCallback, useEffect, useState } from "react";
import { useI18n, type MessageKey } from "@/i18n";
import { getSupabase } from "@/lib/supabase";
import { Button } from "../ui/Button";
import { Chip } from "../ui/Chip";
import { Notice, SelectField, TextAreaField } from "../ui/Field";

type Status = "received" | "in_progress" | "published" | "rejected";
interface Req {
  id: string; status: Status; type: string | null; university: string | null; subject: string | null; reference: string | null; note: string | null;
  needed_by: string | null; image_paths: string[]; reject_reason: string | null; admin_note: string | null; published_drawing_id: string | null; created_at: string;
  user: { full_name: string } | { full_name: string }[] | null;
}
const STATUSES: Status[] = ["received", "in_progress", "published", "rejected"];
const PAGE = 20;
const COLS = "id,status,type,university,subject,reference,note,needed_by,image_paths,reject_reason,admin_note,published_drawing_id,created_at,user:profiles(full_name)";

function Card({ r, photos, drawings, onSaved }: { r: Req; photos: Record<string, string>; drawings: { id: string; title_en: string }[]; onSaved: () => void }) {
  const { t, locale } = useI18n();
  const [status, setStatus] = useState<Status>(r.status);
  const [reason, setReason] = useState(r.reject_reason ?? "");
  const [note, setNote] = useState(r.admin_note ?? "");
  const [drawing, setDrawing] = useState(r.published_drawing_id ?? "");
  const [err, setErr] = useState<MessageKey | null>(null);
  const [saved, setSaved] = useState(false);
  const who = (Array.isArray(r.user) ? r.user[0] : r.user)?.full_name ?? "?";

  async function save() {
    if (status === "published" && !drawing) return setErr("admin.req.needPublished");
    if (status === "rejected" && !reason.trim()) return setErr("admin.req.needReason");
    setErr(null);
    // Changing the status here is what the student sees in "My requests".
    const { error } = await getSupabase()!.from("drawing_requests").update({
      status, reject_reason: status === "rejected" ? reason.trim() : null, admin_note: note.trim() || null, published_drawing_id: status === "published" ? drawing : null,
    }).eq("id", r.id);
    if (error) return setErr("auth.error.generic");
    setSaved(true); onSaved();
  }

  return (
    <li className="space-y-3 border-2 border-fg bg-bg p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-bold">{t("admin.req.by", { name: who })}</p>
        <Chip variant={r.status === "published" ? "solid" : "outline"}>{t(`req.status.${r.status}` as MessageKey)}</Chip>
      </div>
      <p className="text-small text-muted">{new Date(r.created_at).toLocaleString(locale === "ar" ? "ar-EG" : "en-GB")}{r.needed_by ? ` · ${r.needed_by}` : ""}</p>
      <p dir="auto">{[r.type, r.reference, r.subject, r.university].filter(Boolean).join(" · ") || "—"}</p>
      {r.note && <p className="border-s-4 border-line ps-3" dir="auto">{r.note}</p>}
      {r.image_paths?.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {r.image_paths.map((p) => photos[p] ? (
            <li key={p}><a href={photos[p]} target="_blank" rel="noopener noreferrer"><img src={photos[p]} alt="" className="h-28 w-28 border-2 border-fg object-cover" /></a></li>
          ) : null)}
        </ul>
      )}
      <div className="grid gap-3 md:grid-cols-2">
        <SelectField label={t("admin.req.status")} value={status} onChange={(e) => { setSaved(false); setStatus(e.target.value as Status); }}>
          {STATUSES.map((s) => <option key={s} value={s}>{t(`req.status.${s}` as MessageKey)}</option>)}
        </SelectField>
        {status === "published" && (
          <SelectField label={t("admin.req.published")} value={drawing} onChange={(e) => { setSaved(false); setDrawing(e.target.value); }}>
            <option value="">{t("admin.choose")}</option>{drawings.map((d) => <option key={d.id} value={d.id}>{d.title_en}</option>)}
          </SelectField>
        )}
      </div>
      {status === "rejected" && <TextAreaField label={t("admin.req.rejectReason")} rows={2} value={reason} onChange={(e) => { setSaved(false); setReason(e.target.value); }} />}
      <TextAreaField label={t("admin.req.adminNote")} rows={2} value={note} onChange={(e) => { setSaved(false); setNote(e.target.value); }} />
      {err && <Notice>{t(err)}</Notice>}
      {saved && <Notice>{t("profile.saved")}</Notice>}
      <Button onClick={save}>{t("admin.save")}</Button>
    </li>
  );
}

/** Requests queue: photos, details, status, reason, internal note, link to the published drawing. */
export function RequestsAdmin() {
  const { t } = useI18n();
  const [filter, setFilter] = useState<"open" | "all">("open");
  const [rows, setRows] = useState<Req[]>([]);
  const [photos, setPhotos] = useState<Record<string, string>>({});
  const [drawings, setDrawings] = useState<{ id: string; title_en: string }[]>([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");

  const load = useCallback(async (pg: number, f: "open" | "all") => {
    const sb = getSupabase();
    if (!sb) return setStatus("error");
    let q = sb.from("drawing_requests").select(COLS);
    if (f === "open") q = q.in("status", ["received", "in_progress"]);
    const from = pg * PAGE;
    const { data, error } = await q.order("created_at", { ascending: f === "open" }).range(from, from + PAGE);
    if (error) return setStatus("error");
    const all = (data ?? []) as unknown as Req[];
    const batch = all.slice(0, PAGE);
    const paths = batch.flatMap((r) => r.image_paths ?? []);
    if (paths.length) {
      const signed = await sb.storage.from("requests").createSignedUrls(paths, 3600); // private photos: short-lived links
      setPhotos((m) => { const n = { ...m }; (signed.data ?? []).forEach((s) => { if (s.path && s.signedUrl) n[s.path] = s.signedUrl; }); return n; });
    }
    setRows((prev) => (pg === 0 ? batch : [...prev, ...batch]));
    setHasMore(all.length > PAGE); setPage(pg); setStatus("ok");
  }, []);

  useEffect(() => { setStatus("loading"); void load(0, filter); }, [load, filter]);
  useEffect(() => {
    void getSupabase()?.from("drawings").select("id,title_en").is("deleted_at", null).order("created_at", { ascending: false }).limit(500)
      .then(({ data }) => setDrawings((data ?? []) as { id: string; title_en: string }[]));
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        {(["open", "all"] as const).map((f) => (
          <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}
            className={`inline-flex min-h-11 items-center border-2 border-fg px-4 font-semibold ${filter === f ? "bg-fg text-bg" : "bg-bg"}`}>{t(f === "open" ? "admin.req.open" : "admin.req.all")}</button>
        ))}
      </div>
      {status === "loading" && <Notice dashed>{t("auth.loading")}</Notice>}
      {status === "error" && <Notice>{t("lib.error")}</Notice>}
      {status === "ok" && (rows.length === 0 ? <Notice dashed>{t("admin.empty")}</Notice> : (
        <ul className="space-y-4">{rows.map((r) => <Card key={r.id} r={r} photos={photos} drawings={drawings} onSaved={() => undefined} />)}</ul>
      ))}
      {status === "ok" && hasMore && <Button variant="secondary" onClick={() => void load(page + 1, filter)}>{t("lib.loadMore")}</Button>}
    </div>
  );
}
