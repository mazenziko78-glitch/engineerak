"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import Link from "next/link";
import { useI18n, type MessageKey } from "@/i18n";
import { useAuth } from "@/lib/auth";
import { compressImage } from "@/lib/image";
import { uuid } from "@/lib/sheets";
import { getSupabase } from "@/lib/supabase";
import { universities } from "@/lib/universities";
import { RequireAuth } from "../auth/RequireAuth";
import { Button, ButtonLink } from "../ui/Button";
import { DashedCube } from "../ui/DashedCube";
import { Notice, SelectField, TextAreaField, TextField } from "../ui/Field";

interface Photo { id: string; blob: Blob; ext: string; url: string }
interface Dupe { slug: string; title_en: string; title_ar: string | null; sheet_code: string | null }
const TYPE_KEYS: Record<string, MessageKey> = {
  geometric: "type.geometric", orthographic: "type.orthographic", isometric: "type.isometric",
  sections: "type.sections", missing_view: "type.missing_view", dimensioning: "type.dimensioning",
};
const MAX_PHOTOS = 3;

function Form() {
  const { t, locale } = useI18n();
  const { user, profile } = useAuth();
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [f, setF] = useState({ type: "", university: "", subject: "", reference: "", note: "", needed_by: "" });
  const [openCount, setOpenCount] = useState<number | null>(null);
  const [dupes, setDupes] = useState<Dupe[]>([]);
  const [err, setErr] = useState<MessageKey | null>(null);
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const [done, setDone] = useState(false);
  const photosRef = useRef(photos);
  photosRef.current = photos;
  const set = (k: keyof typeof f) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));

  useEffect(() => () => photosRef.current.forEach((p) => URL.revokeObjectURL(p.url)), []);
  useEffect(() => { if (profile?.university) setF((x) => (x.university ? x : { ...x, university: profile.university! })); }, [profile]);

  const countOpen = () => {
    void getSupabase()?.from("drawing_requests").select("id", { count: "exact", head: true }).in("status", ["received", "in_progress"])
      .then(({ count }) => setOpenCount(count ?? 0));
  };
  useEffect(countOpen, [user]);

  // Duplicate hint: drawings that already carry this sheet code
  useEffect(() => {
    const sb = getSupabase();
    const ref = f.reference.replace(/[%,()*\\]/g, " ").trim();
    if (!sb || ref.length < 2) { setDupes([]); return; }
    const id = setTimeout(() => {
      void sb.from("drawings").select("slug,title_en,title_ar,sheet_code").is("deleted_at", null).ilike("sheet_code", `%${ref}%`).limit(5)
        .then(({ data }) => setDupes((data ?? []) as Dupe[]));
    }, 400);
    return () => clearTimeout(id);
  }, [f.reference]);

  async function addFiles(list: FileList | File[]) {
    const files = [...list].slice(0, MAX_PHOTOS - photosRef.current.length);
    if (!files.length) return;
    setErr(null);
    setReading(true);
    for (const file of files) {
      try {
        const c = await compressImage(file);
        setPhotos((p) => [...p, { id: uuid(), blob: c.blob, ext: c.ext, url: URL.createObjectURL(c.blob) }]);
      } catch { setErr("req.photoError"); }
    }
    setReading(false);
  }
  const removePhoto = (id: string) => setPhotos((p) => { const gone = p.find((x) => x.id === id); if (gone) URL.revokeObjectURL(gone.url); return p.filter((x) => x.id !== id); });

  async function submit(e: FormEvent) {
    e.preventDefault();
    const sb = getSupabase();
    if (!sb || !user || busy) return;
    if (!photos.length) return setErr("req.photoRequired");
    if ((openCount ?? 0) >= 3) return setErr("req.limit");
    setErr(null);
    setBusy(true);
    const paths: string[] = [];
    for (const p of photos) {
      const path = `${user.id}/${uuid()}.${p.ext}`; // the database only lets you upload into your own folder
      const { error } = await sb.storage.from("requests").upload(path, p.blob, { contentType: p.blob.type, upsert: false });
      if (error) { setBusy(false); return setErr("auth.error.generic"); }
      paths.push(path);
    }
    const { error } = await sb.from("drawing_requests").insert({
      user_id: user.id, image_paths: paths, type: f.type || null, university: f.university.trim() || null, subject: f.subject.trim() || null,
      reference: f.reference.trim() || null, note: f.note.trim() || null, needed_by: f.needed_by || null,
    });
    setBusy(false);
    if (error) return setErr(error.message.includes("3 open") ? "req.limit" : "auth.error.generic");
    setDone(true);
    countOpen();
  }

  const reset = () => { photos.forEach((p) => URL.revokeObjectURL(p.url)); setPhotos([]); setF((x) => ({ ...x, subject: "", reference: "", note: "", needed_by: "" })); setDone(false); };

  if (done) {
    return (
      <div className="mx-auto max-w-xl px-4 py-10">
        <div className="flex flex-col items-center gap-4 border-2 border-fg bg-bg p-8 text-center">
          <DashedCube /><h1 className="text-h2">{t("req.doneTitle")}</h1><p className="text-muted">{t("req.doneText")}</p>
          <div className="flex flex-wrap justify-center gap-3">
            <ButtonLink href="/request/mine/">{t("req.mine")}</ButtonLink>
            <Button variant="secondary" onClick={reset}>{t("req.another")}</Button>
          </div>
        </div>
      </div>
    );
  }

  const atLimit = (openCount ?? 0) >= 3;
  return (
    <div className="mx-auto max-w-xl space-y-5 px-4 py-8">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-fg pb-3">
        <h1 className="text-h2 md:text-h1">{t("nav.request")}</h1>
        <Link href="/request/mine/" className="inline-flex min-h-11 items-center text-link underline underline-offset-4">{t("req.mine")}</Link>
      </div>
      <p className="text-muted">{t("req.intro")}</p>
      {openCount !== null && <p className="text-small text-muted">{t("req.openCount", { n: openCount })}</p>}
      {atLimit && <Notice>{t("req.limit")}</Notice>}

      <form onSubmit={submit} noValidate className="space-y-5">
        <fieldset className="space-y-3">
          <legend className="font-semibold">{t("req.photos")}</legend>
          {photos.length > 0 && (
            <ul className="grid grid-cols-3 gap-2">
              {photos.map((p, i) => (
                <li key={p.id} className="relative border-2 border-fg bg-bg">
                  <img src={p.url} alt="" className="aspect-square w-full object-cover" />
                  <button type="button" onClick={() => removePhoto(p.id)} aria-label={t("req.removePhoto", { n: i + 1 })}
                    className="absolute end-1 top-1 inline-flex h-11 w-11 items-center justify-center border-2 border-fg bg-bg font-bold hover:bg-fg hover:text-bg">×</button>
                </li>
              ))}
            </ul>
          )}
          {photos.length < MAX_PHOTOS && (
            // Dashed = upload zone. The real file input sits inside the label, so keyboard and screen readers work.
            <label onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); void addFiles(e.dataTransfer.files); }}
              className="flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 border-2 border-dashed border-muted bg-bg p-4 text-center focus-within:outline focus-within:outline-[3px] focus-within:outline-orange hover:border-orange">
              <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => { if (e.target.files) void addFiles(e.target.files); e.target.value = ""; }} />
              <span className="font-semibold">{reading ? t("req.reading") : t("req.addPhoto")}</span>
              <span className="text-small text-muted">{t("req.photoHint")}</span>
            </label>
          )}
          {err === "req.photoError" && <Notice>{t(err)}</Notice>}
          {err === "req.photoRequired" && <Notice>{t(err)}</Notice>}
        </fieldset>

        <SelectField label={t("req.type")} value={f.type} onChange={set("type")}>
          <option value="">{t("req.typePick")}</option>
          {Object.keys(TYPE_KEYS).map((k) => <option key={k} value={k}>{t(TYPE_KEYS[k])}</option>)}
        </SelectField>
        <TextField label={t("auth.university")} list="req-unis" autoComplete="off" value={f.university} onChange={set("university")} />
        <datalist id="req-unis">{universities.map((u) => <option key={u} value={u} />)}</datalist>
        <TextField label={t("lib.subject")} value={f.subject} onChange={set("subject")} />
        <TextField label={t("req.reference")} hint={t("req.referenceHint")} dir="ltr" value={f.reference} onChange={set("reference")} />
        {dupes.length > 0 && (
          <div className="space-y-1 border-2 border-dashed border-muted p-3">
            <p className="font-semibold">{t("req.duplicates")}</p>
            <ul>{dupes.map((d) => (
              <li key={d.slug}><Link href={`/drawings/view/?d=${encodeURIComponent(d.slug)}`} className="inline-flex min-h-11 items-center text-link underline underline-offset-4">
                {locale === "ar" && d.title_ar ? d.title_ar : d.title_en}{d.sheet_code ? ` (${d.sheet_code})` : ""}</Link></li>
            ))}</ul>
          </div>
        )}
        <TextAreaField label={t("req.note")} maxLength={1000} value={f.note} onChange={set("note")} />
        <TextField label={t("req.deadline")} hint={t("req.deadlineHint")} type="date" dir="ltr" value={f.needed_by} onChange={set("needed_by")} />

        {err === "auth.error.generic" && <Notice>{t(err)}</Notice>}
        {err === "req.limit" && !atLimit && <Notice>{t(err)}</Notice>}
        <Button type="submit" className="w-full" disabled={busy || reading || atLimit} aria-busy={busy}>{busy ? t("req.sending") : t("req.submit")}</Button>
      </form>
    </div>
  );
}

export function RequestView() {
  return <RequireAuth><Form /></RequireAuth>;
}
