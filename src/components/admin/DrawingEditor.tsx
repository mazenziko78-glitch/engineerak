"use client";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useI18n } from "@/i18n";
import { useAuth } from "@/lib/auth";
import { validateDrawing, type Drawing, type DrawingIssue } from "@/lib/drawing/schema";
import { typeKey, diffKey } from "@/lib/drawings";
import { getSupabase } from "@/lib/supabase";
import { Button } from "../ui/Button";
import { Notice, SelectField, TextAreaField, TextField } from "../ui/Field";
import { parseYouTube } from "./Crud";

const StepViewer = dynamic(() => import("../drawing/StepViewer").then((m) => m.StepViewer), { ssr: false });

interface StepJ { n: number; [k: string]: unknown }
interface DrawJ { steps: StepJ[]; elements: { step: number }[]; meta: Record<string, unknown>; [k: string]: unknown }
type Parsed = { ok: true; data: Drawing } | { ok: false; errors: DrawingIssue[] };

const TEMPLATE = JSON.stringify({
  version: 1, canvas: { width: 297, height: 210 },
  meta: { title_en: "[PLACEHOLDER] New drawing", type: "geometric" },
  steps: [{ n: 1, title_en: "[PLACEHOLDER] Step one", text_en: "[PLACEHOLDER] Explain this step." }],
  elements: [{ id: "l1", step: 1, role: "visible", type: "line", from: [100, 100], to: [200, 100] }],
}, null, 2);

function parse(text: string): Parsed {
  let json: unknown;
  try { json = JSON.parse(text); } catch (e) { return { ok: false, errors: [{ path: "JSON", message: (e as Error).message }] }; }
  return validateDrawing(json);
}
const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const MONO = "min-h-11 w-full border-2 border-fg bg-bg px-3 py-2 font-mono text-small text-fg";

/** Drawing editor: details form + JSON with live validation + step explanations form + live preview. */
export function DrawingEditor() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [id, setId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const [meta, setMeta] = useState({ slug: "", title_en: "", title_ar: "", type: "geometric", difficulty: "easy", subject_id: "", sheet_code: "", university: "", is_published: false, is_premium: false });
  const [subjects, setSubjects] = useState<{ id: string; name_en: string }[]>([]);
  const [text, setText] = useState(TEMPLATE);
  const [debounced, setDebounced] = useState(TEMPLATE);
  const [video, setVideo] = useState("");
  const [msg, setMsg] = useState<"saved" | "error" | "needTitle" | "slug" | "invalid" | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const sb = getSupabase();
    const param = new URLSearchParams(window.location.search).get("id");
    if (!sb) { setLoading(false); return; }
    void sb.from("subjects").select("id,name_en").is("deleted_at", null).order("sort_order").then(({ data }) => setSubjects((data ?? []) as { id: string; name_en: string }[]));
    if (!param || param === "new") { setLoading(false); return; }
    void sb.from("drawings").select("id,slug,title_en,title_ar,type,difficulty,subject_id,sheet_code,university,is_published,is_premium,data").eq("id", param).maybeSingle().then(({ data }) => {
      if (!data) { setMissing(true); setLoading(false); return; }
      const d = data as Record<string, unknown>;
      setId(d.id as string);
      setMeta({ slug: String(d.slug), title_en: String(d.title_en), title_ar: String(d.title_ar ?? ""), type: String(d.type), difficulty: String(d.difficulty), subject_id: String(d.subject_id ?? ""), sheet_code: String(d.sheet_code ?? ""), university: String(d.university ?? ""), is_published: !!d.is_published, is_premium: !!d.is_premium });
      const pretty = JSON.stringify(d.data, null, 2);
      setText(pretty); setDebounced(pretty);
      setVideo(String((d.data as DrawJ).meta?.youtube_id ?? ""));
      setLoading(false);
    });
  }, []);

  useEffect(() => { const h = setTimeout(() => setDebounced(text), 400); return () => clearTimeout(h); }, [text]);
  const result = useMemo(() => parse(debounced), [debounced]);
  const doc = useMemo<DrawJ | null>(() => { try { const d = JSON.parse(text) as DrawJ; return Array.isArray(d?.steps) ? d : null; } catch { return null; } }, [text]);

  function mutate(fn: (d: DrawJ) => void) {
    let d: DrawJ;
    try { d = JSON.parse(text) as DrawJ; } catch { return; }
    fn(d);
    setText(JSON.stringify(d, null, 2));
  }
  const setStepField = (i: number, k: string, v: string) => mutate((d) => {
    if (v === "") delete d.steps[i][k];
    else d.steps[i][k] = k === "video_t" ? Number(v) : v;
  });
  // Reordering renumbers the steps AND re-points every element to its step's new number.
  const moveStep = (i: number, delta: number) => mutate((d) => {
    const j = i + delta;
    if (j < 0 || j >= d.steps.length) return;
    [d.steps[i], d.steps[j]] = [d.steps[j], d.steps[i]];
    const map = new Map<number, number>();
    d.steps.forEach((s, idx) => { map.set(s.n, idx + 1); s.n = idx + 1; });
    d.elements.forEach((el) => { el.step = map.get(el.step) ?? el.step; });
  });
  const applyVideo = () => mutate((d) => {
    const vid = parseYouTube(video);
    if (vid) d.meta = { ...d.meta, youtube_id: vid }; else delete d.meta.youtube_id;
  });

  async function save() {
    const sb = getSupabase();
    if (!sb || !user || busy) return;
    const slug = meta.slug.trim() || slugify(meta.title_en);
    if (!meta.title_en.trim() || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return setMsg("needTitle");
    const v = parse(text);
    if (!v.ok) return setMsg("invalid");
    setBusy(true);
    const payload = {
      slug, title_en: meta.title_en.trim(), title_ar: meta.title_ar.trim() || null, type: meta.type, difficulty: meta.difficulty,
      subject_id: meta.subject_id || null, sheet_code: meta.sheet_code.trim() || null, university: meta.university.trim() || null,
      is_published: meta.is_published, is_premium: meta.is_premium, data: v.data,
    };
    const res = id
      ? await sb.from("drawings").update(payload).eq("id", id)
      : await sb.from("drawings").insert({ ...payload, author_id: user.id }).select("id").single();
    setBusy(false);
    if (res.error) return setMsg(res.error.code === "23505" ? "slug" : "error");
    setMeta((m) => ({ ...m, slug }));
    if (!id && res.data) {
      const newId = (res.data as { id: string }).id;
      setId(newId);
      window.history.replaceState(null, "", `/admin/drawings/edit/?id=${newId}`);
    }
    setMsg("saved");
  }

  if (loading) return <Notice dashed>{t("auth.loading")}</Notice>;
  if (missing) return <Notice>{t("admin.dr.notFound")}</Notice>;

  const set = (k: keyof typeof meta) => (e: { target: { value: string } }) => { setMsg(null); setMeta((m) => ({ ...m, [k]: e.target.value })); };
  const box = "space-y-4 border-2 border-fg bg-bg p-4";
  return (
    <div className="space-y-4">
      <Link href="/admin/drawings/" className="inline-flex min-h-11 items-center text-link underline underline-offset-4">{t("admin.dr.back")}</Link>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="min-w-0 space-y-6">
          <section className={box}>
            <h2 className="border-b-2 border-fg pb-2 text-h3">{t("admin.dr.details")}</h2>
            <TextField label={t("admin.f.titleEn")} value={meta.title_en} onChange={set("title_en")} onBlur={() => { if (!meta.slug && meta.title_en) setMeta((m) => ({ ...m, slug: slugify(m.title_en) })); }} />
            <TextField label={t("admin.f.titleAr")} dir="rtl" value={meta.title_ar} onChange={set("title_ar")} />
            <TextField label={t("admin.f.slug")} dir="ltr" hint={t("admin.dr.slugHint")} value={meta.slug} onChange={set("slug")} />
            <div className="grid gap-4 sm:grid-cols-2">
              <SelectField label={t("lib.type")} value={meta.type} onChange={set("type")}>{Object.keys(typeKey).map((k) => <option key={k} value={k}>{t(typeKey[k])}</option>)}</SelectField>
              <SelectField label={t("diff.label")} value={meta.difficulty} onChange={set("difficulty")}>{Object.keys(diffKey).map((k) => <option key={k} value={k}>{t(diffKey[k])}</option>)}</SelectField>
              <SelectField label={t("lib.subject")} value={meta.subject_id} onChange={set("subject_id")}>
                <option value="">{t("admin.choose")}</option>{subjects.map((s) => <option key={s.id} value={s.id}>{s.name_en}</option>)}
              </SelectField>
              <TextField label={t("lib.sheetCode")} dir="ltr" value={meta.sheet_code} onChange={set("sheet_code")} />
            </div>
            <TextField label={t("auth.university")} value={meta.university} onChange={set("university")} />
            <TextField label={t("admin.f.video")} dir="ltr" hint={t("admin.f.videoHint")} value={video} onChange={(e) => setVideo(e.target.value)} onBlur={applyVideo} />
            <div className="flex flex-wrap gap-6">
              <label className="flex min-h-11 items-center gap-3 font-semibold"><input type="checkbox" className="h-5 w-5 accent-orange" checked={meta.is_published} onChange={(e) => { setMsg(null); setMeta((m) => ({ ...m, is_published: e.target.checked })); }} />{t("admin.f.publish")}</label>
              <label className="flex min-h-11 items-center gap-3 font-semibold"><input type="checkbox" className="h-5 w-5 accent-orange" checked={meta.is_premium} onChange={(e) => { setMsg(null); setMeta((m) => ({ ...m, is_premium: e.target.checked })); }} />{t("admin.f.premium")}</label>
            </div>
          </section>

          <section className={box}>
            <h2 className="border-b-2 border-fg pb-2 text-h3">{t("admin.dr.json")}</h2>
            <TextAreaField label={t("admin.dr.json")} className={MONO} dir="ltr" spellCheck={false} rows={16} value={text} onChange={(e) => { setMsg(null); setText(e.target.value); }} />
            <div role="status" aria-live="polite">
              {result.ok ? <p className="border-s-4 border-ok ps-3 font-semibold">{t("admin.dr.valid")}</p> : (
                <div className="space-y-1 border-s-4 border-orange ps-3">
                  <p className="font-semibold">{t("admin.dr.invalid", { n: result.errors.length })}</p>
                  <ul className="space-y-1 text-small" dir="ltr">{result.errors.slice(0, 12).map((e, i) => <li key={i}><code className="font-mono">{e.path}</code>: {e.message}</li>)}</ul>
                </div>
              )}
            </div>
          </section>

          <section className={box}>
            <h2 className="border-b-2 border-fg pb-2 text-h3">{t("admin.dr.steps")}</h2>
            {!doc ? <Notice dashed>{t("admin.dr.fixJson")}</Notice> : doc.steps.map((s, i) => (
              <div key={`${i}-${s.n}`} className="space-y-3 border-2 border-dashed border-muted p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-bold">{t("admin.dr.stepN", { n: i + 1 })}</p>
                  <div className="flex gap-1">
                    <Button variant="secondary" aria-label={t("admin.up")} onClick={() => moveStep(i, -1)} disabled={i === 0}>↑</Button>
                    <Button variant="secondary" aria-label={t("admin.down")} onClick={() => moveStep(i, 1)} disabled={i === doc.steps.length - 1}>↓</Button>
                  </div>
                </div>
                <TextField label={t("admin.f.titleEn")} value={String(s.title_en ?? "")} onChange={(e) => setStepField(i, "title_en", e.target.value)} />
                <TextAreaField label={t("admin.dr.textEn")} value={String(s.text_en ?? "")} onChange={(e) => setStepField(i, "text_en", e.target.value)} />
                <TextField label={t("admin.f.titleAr")} dir="rtl" value={String(s.title_ar ?? "")} onChange={(e) => setStepField(i, "title_ar", e.target.value)} />
                <TextAreaField label={t("admin.dr.textAr")} dir="rtl" value={String(s.text_ar ?? "")} onChange={(e) => setStepField(i, "text_ar", e.target.value)} />
                <TextField label={t("admin.dr.tipEn")} value={String(s.tip_en ?? "")} onChange={(e) => setStepField(i, "tip_en", e.target.value)} />
                <TextField label={t("admin.dr.mistakeEn")} value={String(s.mistake_en ?? "")} onChange={(e) => setStepField(i, "mistake_en", e.target.value)} />
                <TextField label={t("admin.dr.videoT")} dir="ltr" inputMode="numeric" value={String(s.video_t ?? "")} onChange={(e) => setStepField(i, "video_t", e.target.value)} />
              </div>
            ))}
          </section>

          {msg === "saved" && <Notice>{t("profile.saved")}</Notice>}
          {msg === "error" && <Notice>{t("auth.error.generic")}</Notice>}
          {msg === "slug" && <Notice>{t("admin.slugTaken")}</Notice>}
          {msg === "needTitle" && <Notice>{t("admin.dr.needTitle")}</Notice>}
          {msg === "invalid" && <Notice>{t("admin.dr.invalid", { n: result.ok ? 0 : result.errors.length })}</Notice>}
          <Button onClick={save} aria-busy={busy}>{busy ? t("auth.loading") : t("admin.save")}</Button>
        </div>

        <div className="min-w-0 space-y-2 lg:sticky lg:top-20 lg:self-start">
          <h2 className="border-b-2 border-fg pb-2 text-h3">{t("admin.dr.preview")}</h2>
          {result.ok
            ? <StepViewer key={result.data.steps.length} drawing={result.data} compact limitGuests={false} />
            : <Notice dashed>{t("admin.dr.invalid", { n: result.errors.length })}</Notice>}
        </div>
      </div>
    </div>
  );
}
