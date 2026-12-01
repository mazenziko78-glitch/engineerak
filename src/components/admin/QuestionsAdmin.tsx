"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useI18n, type MessageKey } from "@/i18n";
import { compressImage } from "@/lib/image";
import { uuid } from "@/lib/sheets";
import { getSupabase } from "@/lib/supabase";
import { Button, ButtonLink } from "../ui/Button";
import { Chip } from "../ui/Chip";
import { Notice, SelectField, TextAreaField, TextField } from "../ui/Field";

interface QRow {
  id: string; sheet_id: string; sort_order: number; type: string; prompt_en: string; prompt_ar: string | null; image_url: string | null;
  options: unknown; hint_en: string | null; hint_ar: string | null; max_attempts: number; linked_drawing_id: string | null; linked_step: number | null; parent_question_id: string | null;
}
interface KRow {
  question_id: string; correct_answer: { value?: unknown } | null; option_explanations: Record<string, { en?: string; ar?: string }> | null;
  solution_en: string | null; solution_ar: string | null; tolerance: number | null; unit: string | null;
}
interface Opt { id: string; text_en: string; text_ar: string }
interface QForm {
  type: string; prompt_en: string; prompt_ar: string; image_url: string | null; hint_en: string; hint_ar: string; max_attempts: string;
  linked_drawing_id: string; linked_step: string; solution_en: string; solution_ar: string;
  opts: Opt[]; correct: string; value: string; tolerance: string; unit: string; expl: Record<string, { en: string; ar: string }>;
}
const TYPES = ["mcq", "true_false", "numeric", "order_steps", "multipart", "drawing"] as const;
const LETTERS = "abcdefgh";
const emptyE = { en: "", ar: "" };

function newForm(type: string): QForm {
  return {
    type, prompt_en: "", prompt_ar: "", image_url: null, hint_en: "", hint_ar: "", max_attempts: type === "drawing" ? "1" : "2",
    linked_drawing_id: "", linked_step: "", solution_en: "", solution_ar: "",
    opts: type === "mcq" ? [{ id: "a", text_en: "", text_ar: "" }, { id: "b", text_en: "", text_ar: "" }]
      : type === "order_steps" ? [{ id: "s1", text_en: "", text_ar: "" }, { id: "s2", text_en: "", text_ar: "" }] : [],
    correct: type === "true_false" ? "true" : "a", value: "", tolerance: "0", unit: "", expl: {},
  };
}
function fromRows(q: QRow, k: KRow | undefined): QForm {
  const f = newForm(q.type);
  f.prompt_en = q.prompt_en; f.prompt_ar = q.prompt_ar ?? ""; f.image_url = q.image_url; f.hint_en = q.hint_en ?? ""; f.hint_ar = q.hint_ar ?? "";
  f.max_attempts = String(q.max_attempts); f.linked_drawing_id = q.linked_drawing_id ?? ""; f.linked_step = q.linked_step ? String(q.linked_step) : "";
  f.solution_en = k?.solution_en ?? ""; f.solution_ar = k?.solution_ar ?? "";
  const raw = Array.isArray(q.options) ? (q.options as Partial<Opt>[]) : [];
  f.opts = raw.map((o) => ({ id: String(o.id), text_en: o.text_en ?? "", text_ar: o.text_ar ?? "" }));
  const cv = k?.correct_answer?.value;
  if (q.type === "mcq") f.correct = String(cv ?? f.opts[0]?.id ?? "a");
  if (q.type === "true_false") f.correct = String(cv ?? true);
  if (q.type === "numeric") { f.value = cv == null ? "" : String(cv); f.tolerance = String(k?.tolerance ?? 0); f.unit = k?.unit ?? ""; }
  if (q.type === "order_steps" && Array.isArray(cv)) f.opts = [...f.opts].sort((a, b) => (cv as string[]).indexOf(a.id) - (cv as string[]).indexOf(b.id));
  for (const [key, v] of Object.entries(k?.option_explanations ?? {})) f.expl[key] = { en: v.en ?? "", ar: v.ar ?? "" };
  return f;
}
const lastLevel = (f: QForm) => (f.type === "mcq" ? f.opts.filter((o) => o.id !== f.correct).map((o) => o.id)
  : f.type === "true_false" ? [f.correct === "true" ? "false" : "true"] : f.type === "multipart" ? [] : ["wrong"]);
function missingExplanations(f: QForm) { return lastLevel(f).filter((id) => !(f.expl[id]?.en ?? "").trim()).length; }

type Built = { error: MessageKey } | { q: Record<string, unknown>; key: Record<string, unknown> | null };
function build(f: QForm): Built {
  if (!f.prompt_en.trim()) return { error: "q.err.prompt" };
  const attempts = f.type === "drawing" ? 1 : parseInt(f.max_attempts, 10);
  if (!Number.isFinite(attempts) || attempts < 1) return { error: "q.err.attempts" };
  const text = (s: string) => s.trim() || null;
  const q: Record<string, unknown> = {
    type: f.type, prompt_en: f.prompt_en.trim(), prompt_ar: text(f.prompt_ar), image_url: f.image_url, hint_en: text(f.hint_en), hint_ar: text(f.hint_ar),
    max_attempts: attempts, linked_drawing_id: f.linked_drawing_id || null, linked_step: f.linked_step ? parseInt(f.linked_step, 10) || null : null, options: null,
  };
  const expl = (ids: string[]) => Object.fromEntries(ids.map((id) => [id, { en: f.expl[id]?.en.trim() ?? "", ar: f.expl[id]?.ar.trim() ?? "" }]).filter(([, v]) => (v as { en: string; ar: string }).en || (v as { en: string; ar: string }).ar));
  const keyBase = { solution_en: text(f.solution_en), solution_ar: text(f.solution_ar), tolerance: null as number | null, unit: null as string | null };
  const opts = f.opts.filter((o) => o.text_en.trim());
  const optJson = (list: Opt[]) => list.map((o) => ({ id: o.id, text_en: o.text_en.trim(), ...(o.text_ar.trim() ? { text_ar: o.text_ar.trim() } : {}) }));
  switch (f.type) {
    case "mcq":
      if (opts.length < 2) return { error: "q.err.options" };
      if (!opts.some((o) => o.id === f.correct)) return { error: "q.err.correct" };
      q.options = optJson(opts);
      return { q, key: { ...keyBase, correct_answer: { value: f.correct }, option_explanations: expl(opts.map((o) => o.id)) } };
    case "true_false":
      return { q, key: { ...keyBase, correct_answer: { value: f.correct === "true" }, option_explanations: expl(["true", "false"]) } };
    case "numeric": {
      const v = Number(f.value.replace(",", ".")), tol = Number(f.tolerance.replace(",", ".") || "0");
      if (f.value.trim() === "" || !Number.isFinite(v)) return { error: "q.err.number" };
      return { q, key: { ...keyBase, tolerance: Number.isFinite(tol) && tol >= 0 ? tol : 0, unit: text(f.unit), correct_answer: { value: v }, option_explanations: expl(["correct", "wrong"]) } };
    }
    case "order_steps":
      if (opts.length < 2) return { error: "q.err.steps" };
      q.options = optJson(opts);
      return { q, key: { ...keyBase, correct_answer: { value: opts.map((o) => o.id) }, option_explanations: expl(["correct", "wrong"]) } };
    case "drawing":
      return { q, key: { ...keyBase, correct_answer: null, option_explanations: expl(["correct", "wrong"]) } };
    default: // multipart: graded through its parts, so no answer key
      return { q, key: null };
  }
}

function ImageBox({ label, value, onChange }: { label: string; value: string | null; onChange: (v: string | null) => void }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  async function pick(file: File) {
    const sb = getSupabase();
    if (!sb) return;
    setBusy(true);
    try {
      const c = await compressImage(file);
      const path = `questions/${uuid()}.${c.ext}`;
      const { error } = await sb.storage.from("public-media").upload(path, c.blob, { contentType: c.blob.type });
      if (!error) onChange(sb.storage.from("public-media").getPublicUrl(path).data.publicUrl);
    } catch { /* shown as "no image" */ }
    setBusy(false);
  }
  return (
    <div className="space-y-2">
      <p className="font-semibold">{label}</p>
      {value && <img src={value} alt="" className="max-h-32 w-auto border-2 border-fg" />}
      <div className="flex flex-wrap gap-2">
        <label className="inline-flex min-h-11 cursor-pointer items-center border-2 border-dashed border-muted px-4 font-semibold focus-within:outline focus-within:outline-[3px] focus-within:outline-orange hover:border-orange">
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void pick(f); e.target.value = ""; }} />
          {busy ? t("admin.uploading") : t("admin.chooseImage")}
        </label>
        {value && <Button variant="secondary" onClick={() => onChange(null)}>{t("admin.removeImage")}</Button>}
      </div>
    </div>
  );
}

/** The form for one question: shows only the fields its type needs. */
function QuestionForm({ initial, isNew, isPart, drawings, onSave, onCancel, error, busy }: {
  initial: QForm; isNew: boolean; isPart: boolean; drawings: { value: string; label: string }[]; onSave: (f: QForm) => void; onCancel: () => void; error: MessageKey | null; busy: boolean;
}) {
  const { t } = useI18n();
  const [f, setF] = useState(initial);
  const set = <K extends keyof QForm>(k: K, v: QForm[K]) => setF((x) => ({ ...x, [k]: v }));
  const setExpl = (id: string, lang: "en" | "ar", v: string) => setF((x) => ({ ...x, expl: { ...x.expl, [id]: { ...(x.expl[id] ?? emptyE), [lang]: v } } }));
  const setOpt = (i: number, k: keyof Opt, v: string) => setF((x) => ({ ...x, opts: x.opts.map((o, j) => (j === i ? { ...o, [k]: v } : o)) }));
  const addOpt = () => setF((x) => {
    if (x.type === "mcq") { const id = [...LETTERS].find((c) => !x.opts.some((o) => o.id === c)); return id ? { ...x, opts: [...x.opts, { id, text_en: "", text_ar: "" }] } : x; }
    let n = x.opts.length + 1; while (x.opts.some((o) => o.id === `s${n}`)) n++;
    return { ...x, opts: [...x.opts, { id: `s${n}`, text_en: "", text_ar: "" }] };
  });
  const delOpt = (i: number) => setF((x) => ({ ...x, opts: x.opts.filter((_, j) => j !== i) }));
  const moveOpt = (i: number, d: number) => setF((x) => { const j = i + d; if (j < 0 || j >= x.opts.length) return x; const o = [...x.opts]; [o[i], o[j]] = [o[j], o[i]]; return { ...x, opts: o }; });
  const pair = (id: string, en: MessageKey, ar: MessageKey) => (
    <div className="grid gap-3 md:grid-cols-2">
      <TextAreaField label={t(en)} dir="ltr" rows={2} value={f.expl[id]?.en ?? ""} onChange={(e) => setExpl(id, "en", e.target.value)} />
      <TextAreaField label={t(ar)} dir="rtl" rows={2} value={f.expl[id]?.ar ?? ""} onChange={(e) => setExpl(id, "ar", e.target.value)} />
    </div>
  );
  const warn = missingExplanations(f);
  const ts = f.type;

  return (
    <div className="space-y-4 border-4 border-orange bg-bg p-4">
      <SelectField label={t("q.type")} value={f.type} disabled={!isNew} hint={!isNew ? t("q.typeLocked") : undefined}
        onChange={(e) => setF((x) => ({ ...newForm(e.target.value), prompt_en: x.prompt_en, prompt_ar: x.prompt_ar, image_url: x.image_url }))}>
        {TYPES.filter((x) => (isNew || x === f.type) && !(isPart && x === "multipart")).map((x) => <option key={x} value={x}>{t(`q.type.${x}` as MessageKey)}</option>)}
      </SelectField>
      <div className="grid gap-3 md:grid-cols-2">
        <TextAreaField label={t("q.promptEn")} dir="ltr" value={f.prompt_en} onChange={(e) => set("prompt_en", e.target.value)} />
        <TextAreaField label={t("q.promptAr")} dir="rtl" value={f.prompt_ar} onChange={(e) => set("prompt_ar", e.target.value)} />
      </div>
      <ImageBox label={t("q.image")} value={f.image_url} onChange={(v) => set("image_url", v)} />

      {(ts === "mcq" || ts === "order_steps") && (
        <fieldset className="space-y-3">
          {ts === "order_steps" && <p className="text-muted">{t("q.orderHint")}</p>}
          {f.opts.map((o, i) => (
            <div key={o.id} className="space-y-2 border-2 border-dashed border-muted p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold">{ts === "mcq" ? t("q.optionN", { n: i + 1 }) : t("q.stepN", { n: i + 1 })}</p>
                <div className="flex gap-1">
                  {ts === "order_steps" && <>
                    <Button variant="secondary" aria-label={t("admin.up")} disabled={i === 0} onClick={() => moveOpt(i, -1)}>↑</Button>
                    <Button variant="secondary" aria-label={t("admin.down")} disabled={i === f.opts.length - 1} onClick={() => moveOpt(i, 1)}>↓</Button>
                  </>}
                  <Button variant="secondary" disabled={f.opts.length <= 2} onClick={() => delOpt(i)}>{t("q.remove")}</Button>
                </div>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                <TextField label={t("q.optEn")} dir="ltr" value={o.text_en} onChange={(e) => setOpt(i, "text_en", e.target.value)} />
                <TextField label={t("q.optAr")} dir="rtl" value={o.text_ar} onChange={(e) => setOpt(i, "text_ar", e.target.value)} />
              </div>
              {ts === "mcq" && (
                <>
                  <label className="flex min-h-11 items-center gap-3 font-semibold">
                    <input type="radio" name="correct" className="h-5 w-5 accent-orange" checked={f.correct === o.id} onChange={() => set("correct", o.id)} />{t("q.correct")}
                  </label>
                  {pair(o.id, "q.explEn", "q.explAr")}
                </>
              )}
            </div>
          ))}
          <Button variant="secondary" disabled={ts === "mcq" && f.opts.length >= LETTERS.length} onClick={addOpt}>{ts === "mcq" ? t("q.addOption") : t("q.addStep")}</Button>
        </fieldset>
      )}

      {ts === "true_false" && (
        <fieldset className="space-y-3">
          {(["true", "false"] as const).map((v) => (
            <div key={v} className="space-y-2 border-2 border-dashed border-muted p-3">
              <label className="flex min-h-11 items-center gap-3 font-semibold">
                <input type="radio" name="tf" className="h-5 w-5 accent-orange" checked={f.correct === v} onChange={() => set("correct", v)} />
                {t(v === "true" ? "sheet.true" : "sheet.false")} — {t("q.correct")}
              </label>
              {pair(v, "q.explEn", "q.explAr")}
            </div>
          ))}
        </fieldset>
      )}

      {ts === "numeric" && (
        <div className="grid gap-3 sm:grid-cols-3">
          <TextField label={t("q.value")} dir="ltr" inputMode="decimal" value={f.value} onChange={(e) => set("value", e.target.value)} />
          <TextField label={t("q.tolerance")} dir="ltr" inputMode="decimal" value={f.tolerance} onChange={(e) => set("tolerance", e.target.value)} />
          <TextField label={t("q.unit")} dir="ltr" placeholder="mm" value={f.unit} onChange={(e) => set("unit", e.target.value)} />
        </div>
      )}

      {(ts === "numeric" || ts === "order_steps" || ts === "drawing") && (
        <div className="space-y-3">
          {pair("correct", "q.explOkEn", "q.explOkAr")}
          {pair("wrong", "q.explNoEn", "q.explNoAr")}
        </div>
      )}

      {ts !== "multipart" && (
        <>
          <div className="grid gap-3 md:grid-cols-2">
            <TextAreaField label={t("q.hintEn")} dir="ltr" rows={2} value={f.hint_en} onChange={(e) => set("hint_en", e.target.value)} />
            <TextAreaField label={t("q.hintAr")} dir="rtl" rows={2} value={f.hint_ar} onChange={(e) => set("hint_ar", e.target.value)} />
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <TextAreaField label={t("q.solutionEn")} dir="ltr" value={f.solution_en} onChange={(e) => set("solution_en", e.target.value)} />
            <TextAreaField label={t("q.solutionAr")} dir="rtl" value={f.solution_ar} onChange={(e) => set("solution_ar", e.target.value)} />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {ts !== "drawing" && <TextField label={t("q.attempts")} dir="ltr" inputMode="numeric" value={f.max_attempts} onChange={(e) => set("max_attempts", e.target.value)} />}
            <SelectField label={t("q.drawing")} value={f.linked_drawing_id} onChange={(e) => set("linked_drawing_id", e.target.value)}>
              <option value="">{t("admin.choose")}</option>{drawings.map((d) => <option key={d.value} value={d.value}>{d.label}</option>)}
            </SelectField>
            <TextField label={t("q.step")} dir="ltr" inputMode="numeric" value={f.linked_step} onChange={(e) => set("linked_step", e.target.value)} />
          </div>
        </>
      )}

      {warn > 0 && <p className="border-s-4 border-orange ps-3 text-small font-semibold">{t("q.warn", { n: warn })}</p>}
      {error && <Notice>{t(error)}</Notice>}
      <div className="flex gap-2">
        <Button onClick={() => onSave(f)} aria-busy={busy}>{busy ? t("auth.loading") : t("admin.save")}</Button>
        <Button variant="secondary" onClick={onCancel}>{t("profile.cancel")}</Button>
      </div>
    </div>
  );
}

/** /admin/sheets/questions/?s=<sheet id> : the sheet builder. Writes the public question AND its secret answer key. */
export function QuestionsAdmin() {
  const { t } = useI18n();
  const [sheetId, setSheetId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [rows, setRows] = useState<QRow[]>([]);
  const [keys, setKeys] = useState<Record<string, KRow>>({});
  const [drawings, setDrawings] = useState<{ value: string; label: string }[]>([]);
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");
  const [editing, setEditing] = useState<{ id: string | null; parent: string | null; form: QForm } | null>(null);
  const [err, setErr] = useState<MessageKey | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);

  const load = useCallback(async (sid: string) => {
    const sb = getSupabase();
    if (!sb) return setStatus("error");
    const [sh, qs, dr] = await Promise.all([
      sb.from("sheets").select("title_en").eq("id", sid).maybeSingle(),
      sb.from("questions").select("id,sheet_id,sort_order,type,prompt_en,prompt_ar,image_url,options,hint_en,hint_ar,max_attempts,linked_drawing_id,linked_step,parent_question_id").eq("sheet_id", sid).is("deleted_at", null).order("sort_order"),
      sb.from("drawings").select("id,title_en").is("deleted_at", null).order("title_en").limit(500),
    ]);
    if (sh.error || qs.error || !sh.data) return setStatus("error");
    const list = (qs.data ?? []) as QRow[];
    const ks = list.length ? await sb.from("question_keys").select("question_id,correct_answer,option_explanations,solution_en,solution_ar,tolerance,unit").in("question_id", list.map((q) => q.id)) : { data: [] };
    const map: Record<string, KRow> = {};
    ((ks.data ?? []) as KRow[]).forEach((k) => { map[k.question_id] = k; });
    setTitle((sh.data as { title_en: string }).title_en);
    setRows(list); setKeys(map);
    setDrawings(((dr.data ?? []) as { id: string; title_en: string }[]).map((d) => ({ value: d.id, label: d.title_en })));
    setStatus("ok");
  }, []);
  useEffect(() => {
    const sid = new URLSearchParams(window.location.search).get("s");
    setSheetId(sid);
    if (sid) void load(sid); else setStatus("error");
  }, [load]);

  async function save(form: QForm) {
    const sb = getSupabase();
    if (!sb || !editing || !sheetId || busy) return;
    const built = build(form);
    if ("error" in built) return setErr(built.error);
    setErr(null); setBusy(true);
    let id = editing.id;
    if (id) {
      const { error } = await sb.from("questions").update(built.q).eq("id", id);
      if (error) { setBusy(false); return setErr("auth.error.generic"); }
    } else {
      const sibs = rows.filter((r) => (r.parent_question_id ?? null) === editing.parent).length;
      const { data, error } = await sb.from("questions").insert({ ...built.q, sheet_id: sheetId, parent_question_id: editing.parent, sort_order: sibs + 1 }).select("id").single();
      if (error || !data) { setBusy(false); return setErr("auth.error.generic"); }
      id = (data as { id: string }).id;
    }
    if (built.key) {
      const { error } = await sb.from("question_keys").upsert({ question_id: id, ...built.key }, { onConflict: "question_id" });
      if (error) { setBusy(false); return setErr("auth.error.generic"); }
    }
    setBusy(false); setEditing(null);
    await load(sheetId);
  }

  async function remove(q: QRow) {
    const sb = getSupabase();
    if (!sb || !sheetId) return;
    const now = new Date().toISOString();
    await sb.from("questions").update({ deleted_at: now }).eq("id", q.id);
    await sb.from("questions").update({ deleted_at: now }).eq("parent_question_id", q.id); // its parts go too
    setConfirm(null);
    await load(sheetId);
  }

  async function move(q: QRow, dir: -1 | 1) {
    const sb = getSupabase();
    if (!sb || !sheetId) return;
    const sibs = rows.filter((r) => (r.parent_question_id ?? null) === (q.parent_question_id ?? null));
    const i = sibs.findIndex((r) => r.id === q.id), j = i + dir;
    if (j < 0 || j >= sibs.length) return;
    const next = [...sibs];
    [next[i], next[j]] = [next[j], next[i]];
    await Promise.all(next.map((r, idx) => sb.from("questions").update({ sort_order: idx + 1 }).eq("id", r.id)));
    await load(sheetId);
  }

  if (status === "loading") return <Notice dashed>{t("auth.loading")}</Notice>;
  if (status === "error") return <Notice>{t("lib.error")}</Notice>;

  const top = rows.filter((r) => !r.parent_question_id);
  const partsOf = (id: string) => rows.filter((r) => r.parent_question_id === id);
  const row = (q: QRow, indent: boolean, n: string) => (
    <li key={q.id} className={`flex flex-wrap items-center gap-2 border-b border-line px-3 py-2 last:border-b-0 ${indent ? "ms-6 border-s-4" : ""}`}>
      <span className="w-8 shrink-0 font-bold text-muted" dir="ltr">{n}</span>
      <div className="min-w-0 flex-1">
        <Chip>{t(`q.type.${q.type}` as MessageKey)}</Chip>
        <p className="mt-1 line-clamp-2" dir="auto">{q.prompt_en}</p>
      </div>
      <div className="flex flex-wrap gap-1">
        <Button variant="secondary" aria-label={t("admin.up")} onClick={() => void move(q, -1)}>↑</Button>
        <Button variant="secondary" aria-label={t("admin.down")} onClick={() => void move(q, 1)}>↓</Button>
        {q.type === "multipart" && <Button variant="secondary" onClick={() => { setErr(null); setEditing({ id: null, parent: q.id, form: newForm("mcq") }); }}>{t("q.addPart")}</Button>}
        <Button variant="secondary" onClick={() => { setErr(null); setEditing({ id: q.id, parent: q.parent_question_id, form: fromRows(q, keys[q.id]) }); }}>{t("admin.edit")}</Button>
        {confirm === q.id ? <Button onClick={() => void remove(q)}>{t("admin.confirmDelete")}</Button> : <Button variant="secondary" onClick={() => setConfirm(q.id)}>{t("admin.delete")}</Button>}
      </div>
    </li>
  );

  return (
    <div className="space-y-4">
      <Link href="/admin/sheets/" className="inline-flex min-h-11 items-center text-link underline underline-offset-4">{t("admin.nav.sheets")}</Link>
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-fg pb-2">
        <h2 className="text-h2" dir="auto">{title}</h2>
        <div className="flex flex-wrap gap-2">
          {sheetId && <ButtonLink href={`/sheets/view/?s=${sheetId}`} variant="secondary">{t("admin.sheets.preview")}</ButtonLink>}
          <Button onClick={() => { setErr(null); setEditing({ id: null, parent: null, form: newForm("mcq") }); }}>{t("q.new")}</Button>
        </div>
      </div>
      {editing && (
        <>
          {editing.parent && <p className="text-muted">{t("q.partOf", { title: rows.find((r) => r.id === editing.parent)?.prompt_en ?? "" })}</p>}
          <QuestionForm key={editing.id ?? `new-${editing.parent}`} initial={editing.form} isNew={!editing.id} isPart={!!editing.parent} onSave={(f) => void save(f)} onCancel={() => setEditing(null)} drawings={drawings} error={err} busy={busy} />
        </>
      )}
      {top.length === 0 ? <Notice dashed>{t("q.none")}</Notice> : (
        <ol className="border-2 border-fg bg-bg">
          {top.flatMap((q, i) => [row(q, false, String(i + 1)), ...partsOf(q.id).map((p, j) => row(p, true, `${i + 1}.${j + 1}`))])}
        </ol>
      )}
    </div>
  );
}
