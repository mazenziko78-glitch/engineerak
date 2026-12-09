"use client";
import { useCallback, useEffect, useState } from "react";
import { useI18n, type MessageKey } from "@/i18n";
import { getSupabase } from "@/lib/supabase";
import { Button } from "../ui/Button";
import { Chip } from "../ui/Chip";
import { Notice, SelectField, TextAreaField } from "../ui/Field";

type Status = "new" | "reviewing" | "used" | "rejected";
interface FileRef { path: string; name: string; type: string; size: number }
interface Item {
  id: string; kind: string; title: string; full_name: string; email: string; phone: string | null; university: string | null; subject: string | null; note: string | null;
  files: FileRef[]; status: Status; admin_note: string | null; created_at: string;
}
const STATUSES: Status[] = ["new", "reviewing", "used", "rejected"];
const PAGE = 20;
const COLS = "id,kind,title,full_name,email,phone,university,subject,note,files,status,admin_note,created_at";
const fmtSize = (b: number) => (b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

function Card({ it, urls, onChanged }: { it: Item; urls: Record<string, string>; onChanged: () => void }) {
  const { t, locale } = useI18n();
  const [status, setStatus] = useState<Status>(it.status);
  const [note, setNote] = useState(it.admin_note ?? "");
  const [msg, setMsg] = useState<"saved" | "error" | null>(null);
  const [confirm, setConfirm] = useState(false);

  async function save() {
    const { error } = await getSupabase()!.from("contributions").update({ status, admin_note: note.trim() || null }).eq("id", it.id);
    setMsg(error ? "error" : "saved");
    if (!error) onChanged();
  }
  async function remove() {
    const sb = getSupabase()!;
    await sb.storage.from("contributions").remove(it.files.map((f) => f.path)); // delete the files too, so the free storage doesn't fill up
    await sb.from("contributions").delete().eq("id", it.id);
    onChanged();
  }

  return (
    <li className="space-y-3 border-2 border-fg bg-bg p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0"><p className="font-bold" dir="auto">{it.title}</p>
          <p className="text-small text-muted">{t("admin.ct.from", { name: it.full_name })} · {new Date(it.created_at).toLocaleString(locale === "ar" ? "ar-EG" : "en-GB")}</p></div>
        <div className="flex gap-2"><Chip>{t(`ct.kind.${it.kind}` as MessageKey)}</Chip><Chip variant={it.status === "new" ? "solid" : "outline"}>{t(`admin.ct.${it.status}` as MessageKey)}</Chip></div>
      </div>
      <p className="text-small" dir="auto">
        <a href={`mailto:${it.email}`} className="text-link underline underline-offset-4" dir="ltr">{it.email}</a>
        {it.phone && <> · <a href={`tel:${it.phone}`} className="text-link underline underline-offset-4" dir="ltr">{it.phone}</a></>}
        {[it.university, it.subject].filter(Boolean).length > 0 && <> · {[it.university, it.subject].filter(Boolean).join(" · ")}</>}
      </p>
      {it.note && <p className="border-s-4 border-line ps-3" dir="auto">{it.note}</p>}
      <ul className="flex flex-wrap gap-3">
        {it.files.map((f) => {
          const url = urls[f.path];
          if (!url) return null;
          return f.type === "application/pdf" ? (
            <li key={f.path}><a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-2 border-2 border-fg px-3 hover:border-orange"><Chip variant="solid">PDF</Chip><span dir="auto" className="max-w-48 truncate">{f.name}</span><span className="text-small text-muted" dir="ltr">{fmtSize(f.size)}</span></a></li>
          ) : (
            <li key={f.path}><a href={url} target="_blank" rel="noopener noreferrer" title={f.name}><img src={url} alt={f.name} className="h-28 w-28 border-2 border-fg object-cover hover:border-orange" /></a></li>
          );
        })}
      </ul>
      <div className="grid gap-3 md:grid-cols-2">
        <SelectField label={t("admin.req.status")} value={status} onChange={(e) => { setMsg(null); setStatus(e.target.value as Status); }}>
          {STATUSES.map((s) => <option key={s} value={s}>{t(`admin.ct.${s}` as MessageKey)}</option>)}
        </SelectField>
        <TextAreaField label={t("admin.req.adminNote")} rows={2} value={note} onChange={(e) => { setMsg(null); setNote(e.target.value); }} />
      </div>
      {msg === "saved" && <Notice>{t("profile.saved")}</Notice>}
      {msg === "error" && <Notice>{t("auth.error.generic")}</Notice>}
      <div className="flex flex-wrap gap-2">
        <Button onClick={save}>{t("admin.save")}</Button>
        {confirm ? <Button onClick={() => void remove()}>{t("admin.confirmDelete")}</Button> : <Button variant="secondary" onClick={() => setConfirm(true)}>{t("admin.delete")}</Button>}
      </div>
    </li>
  );
}

/** Admin > Sent files: everything people uploaded (PDF sheets, drawing images), with contact details and a status. */
export function ContributionsAdmin() {
  const { t } = useI18n();
  const [filter, setFilter] = useState<"new" | "all">("new");
  const [rows, setRows] = useState<Item[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");

  const load = useCallback(async (pg: number, f: "new" | "all") => {
    const sb = getSupabase();
    if (!sb) return setStatus("error");
    let q = sb.from("contributions").select(COLS);
    if (f === "new") q = q.eq("status", "new");
    const from = pg * PAGE;
    const { data, error } = await q.order("created_at", { ascending: f === "new" }).range(from, from + PAGE);
    if (error) return setStatus("error");
    const all = (data ?? []) as Item[];
    const batch = all.slice(0, PAGE);
    const paths = batch.flatMap((r) => r.files.map((x) => x.path));
    if (paths.length) {
      const signed = await sb.storage.from("contributions").createSignedUrls(paths, 3600); // private files: short-lived links
      setUrls((m) => { const n = { ...m }; (signed.data ?? []).forEach((s) => { if (s.path && s.signedUrl) n[s.path] = s.signedUrl; }); return n; });
    }
    setRows((prev) => (pg === 0 ? batch : [...prev, ...batch]));
    setHasMore(all.length > PAGE); setPage(pg); setStatus("ok");
  }, []);
  useEffect(() => { setStatus("loading"); void load(0, filter); }, [load, filter]);

  return (
    <div className="max-w-4xl space-y-4">
      <div className="flex gap-2">
        {(["new", "all"] as const).map((f) => (
          <button key={f} type="button" aria-pressed={filter === f} onClick={() => setFilter(f)}
            className={`inline-flex min-h-11 items-center border-2 border-fg px-4 font-semibold ${filter === f ? "bg-fg text-bg" : "bg-bg"}`}>{t(f === "new" ? "admin.ct.new" : "admin.req.all")}</button>
        ))}
      </div>
      {status === "loading" && <Notice dashed>{t("auth.loading")}</Notice>}
      {status === "error" && <Notice>{t("admin.ct.error")}</Notice>}
      {status === "ok" && (rows.length === 0 ? <Notice dashed>{t("admin.empty")}</Notice> : (
        <ul className="space-y-4">{rows.map((r) => <Card key={r.id} it={r} urls={urls} onChanged={() => void load(0, filter)} />)}</ul>
      ))}
      {status === "ok" && hasMore && <Button variant="secondary" onClick={() => void load(page + 1, filter)}>{t("lib.loadMore")}</Button>}
    </div>
  );
}
