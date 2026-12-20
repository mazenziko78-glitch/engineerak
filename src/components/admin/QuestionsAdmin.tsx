"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useI18n, type MessageKey } from "@/i18n";
import { compressImage } from "@/lib/image";
import { uuid } from "@/lib/sheets";
import { getSupabase } from "@/lib/supabase";
import { translateItems } from "@/lib/translate";
import { parseWorksheet, type ImportedQuestion } from "@/lib/parseSheet";
import { Button, ButtonLink } from "../ui/Button";
import { Chip } from "../ui/Chip";
import { Notice, SelectField, TextAreaField, TextField } from "../ui/Field";

interface QRow {
  id: string; sheet_id: string; sort_order: number; type: string; prompt_en: string; prompt_ar: string | null; image_url: string | null; image_text: string | null;
  options: unknown; hint_en: string | null; hint_ar: string | null; max_attempts: number; linked_drawing_id: string | null; linked_step: number | null; parent_question_id: string | null;
}
interface KRow {
  question_id: string; correct_answer: { value?: unknown } | null; option_explanations: Record<string, { en?: string; ar?: string }> | null;
  solution_en: string | null; solution_ar: string | null; tolerance: number | null; unit: string | null;
}
interface Opt { id: string; text_en: string; text_ar: string }
interface QForm {
  type: string; prompt_en: string; prompt_ar: string; image_url: string | null; image_text: string; hint_en: string; hint_ar: string; max_attempts: string;
  linked_drawing_id: string; linked_step: string; solution_en: string; solution_ar: string;
  opts: Opt[]; correct: string; value: string; tolerance: string; unit: string; expl: Record<string, { en: string; ar: string }>;
}
const TYPES = ["mcq", "true_false", "numeric", "order_steps", "multipart", "drawing"] as const;
const LETTERS = "abcdefgh";
const emptyE = { en: "", ar: "" };
/** "Letters only" multiple choice: option texts are just A, B, C, D. The real choices are drawn inside the question image. */
const isLettersOnly = (opts: Opt[]) => opts.length >= 2 && opts.every((o) => o.text_en === o.id.toUpperCase() && !o.text_ar.trim());

function newForm(type: string): QForm {
  return {
    type, prompt_en: "", prompt_ar: "", image_url: null, image_text: "", hint_en: "", hint_ar: "", max_attempts: type === "drawing" ? "1" : "2",
    linked_drawing_id: "", linked_step: "", solution_en: "", solution_ar: "",
    opts: type === "mcq" ? [{ id: "a", text_en: "", text_ar: "" }, { id: "b", text_en: "", text_ar: "" }]
      : type === "order_steps" ? [{ id: "s1", text_en: "", text_ar: "" }, { id: "s2", text_en: "", text_ar: "" }] : [],
    correct: type === "true_false" ? "true" : "a", value: "", tolerance: "0", unit: "", expl: {},
  };
}
function fromRows(q: QRow, k: KRow | undefined): QForm {
  const f = newForm(q.type);
  f.prompt_en = q.prompt_en; f.prompt_ar = q.prompt_ar ?? ""; f.image_url = q.image_url; f.image_text = q.image_text ?? ""; f.hint_en = q.hint_en ?? ""; f.hint_ar = q.hint_ar ?? "";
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
    type: f.type, prompt_en: f.prompt_en.trim(), prompt_ar: text(f.prompt_ar), image_url: f.image_url, image_text: f.image_url ? text(f.image_text) : null, hint_en: text(f.hint_en), hint_ar: text(f.hint_ar),
    max_attempts: attempts, linked_drawing_id: f.linked_drawing_id || null, linked_step: f.linked_step ? parseInt(f.linked_step, 10) || null : null, options: null,
  };
  const expl = (ids: string[]) => Object.fromEntries(ids.map((id) => [id, { en: f.expl[id]?.en.trim() ?? "", ar: f.expl[id]?.ar.trim() ?? "" }]).filter(([, v]) => (v as { en: string; ar: string }).en || (v as { en: string; ar: string }).ar));
  const keyBase = { solution_en: text(f.solution_en), solution_ar: text(f.solution_ar), tolerance: null as number | null, unit: null as string | null };
  const opts = f.opts.filter((o) => o.text_en.trim());
  const optJson = (list: Opt[]) => list.map((o) => ({ id: o.id, text_en: o.text_en.trim(), ...(o.text_ar.trim() ? { text_ar: o.text_ar.trim() } : {}) }));
  switch (f.type) {
    case "mcq":
      if (opts.length < 2) return { error: "q.err.options" };
      if (isLettersOnly(opts) && !f.image_url) return { error: "q.err.lettersImage" };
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
  const [letters, setLetters] = useState(() => initial.type === "mcq" && isLettersOnly(initial.opts));
  const set = <K extends keyof QForm>(k: K, v: QForm[K]) => setF((x) => ({ ...x, [k]: v }));
  const setExpl = (id: string, lang: "en" | "ar", v: string) => setF((x) => ({ ...x, expl: { ...x.expl, [id]: { ...(x.expl[id] ?? emptyE), [lang]: v } } }));
  const setOpt = (i: number, k: keyof Opt, v: string) => setF((x) => ({ ...x, opts: x.opts.map((o, j) => (j === i ? { ...o, [k]: v } : o)) }));
  const toggleLetters = (on: boolean) => {
    setLetters(on);
    setF((x) => {
      if (!on) return { ...x, opts: x.opts.map((o) => ({ ...o, text_en: "", text_ar: "" })) }; // back to typed choices
      const n = Math.min(x.opts.length > 2 ? x.opts.length : 4, LETTERS.length); // default A B C D
      const opts = [...LETTERS].slice(0, n).map((id) => ({ id, text_en: id.toUpperCase(), text_ar: "" }));
      return { ...x, opts, correct: opts.some((o) => o.id === x.correct) ? x.correct : "a" };
    });
  };
  const addOpt = () => setF((x) => {
    if (x.type === "mcq") { const id = [...LETTERS].find((c) => !x.opts.some((o) => o.id === c)); return id ? { ...x, opts: [...x.opts, { id, text_en: letters ? id.toUpperCase() : "", text_ar: "" }] } : x; }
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
  const [tr, setTr] = useState<{ busy: boolean; msg: MessageKey | null; n: number }>({ busy: false, msg: null, n: 0 });

  /** Fill every empty English/Arabic counterpart by AI. Only empty fields are filled; the admin reviews before saving. */
  async function autoTranslate() {
    const toAr: Record<string, string> = {}, toEn: Record<string, string> = {};
    const add = (key: string, en: string, ar: string) => {
      if (en.trim() && !ar.trim()) toAr[key] = en; else if (ar.trim() && !en.trim()) toEn[key] = ar;
    };
    add("prompt", f.prompt_en, f.prompt_ar);
    if (ts !== "multipart") { add("hint", f.hint_en, f.hint_ar); add("solution", f.solution_en, f.solution_ar); }
    if ((ts === "mcq" && !letters) || ts === "order_steps") f.opts.forEach((o) => add(`opt:${o.id}`, o.text_en, o.text_ar));
    const explIds = ts === "mcq" ? f.opts.map((o) => o.id) : ts === "true_false" ? ["true", "false"] : ts === "multipart" ? [] : ["correct", "wrong"];
    explIds.forEach((id) => add(`expl:${id}`, f.expl[id]?.en ?? "", f.expl[id]?.ar ?? ""));
    if (!Object.keys(toAr).length && !Object.keys(toEn).length) { setTr({ busy: false, msg: "q.trNone", n: 0 }); return; }
    setTr({ busy: true, msg: null, n: 0 });
    const [a, b] = await Promise.all([
      Object.keys(toAr).length ? translateItems("ar", toAr) : Promise.resolve(null),
      Object.keys(toEn).length ? translateItems("en", toEn) : Promise.resolve(null),
    ]);
    const bad = [a, b].find((r) => r && !r.ok);
    const got: { lang: "en" | "ar"; items: Record<string, string> }[] = [];
    if (a?.ok) got.push({ lang: "ar", items: a.items });
    if (b?.ok) got.push({ lang: "en", items: b.items });
    const n = got.reduce((c, g) => c + Object.keys(g.items).length, 0);
    setF((x) => {
      let y = x;
      for (const { lang, items } of got) for (const [key, val] of Object.entries(items)) {
        const [kind, id] = key.split(":");
        const f2 = (lang === "ar" ? "ar" : "en") as "ar" | "en";
        if (kind === "prompt" || kind === "hint" || kind === "solution") {
          const field = `${kind}_${f2}` as "prompt_en" | "prompt_ar" | "hint_en" | "hint_ar" | "solution_en" | "solution_ar";
          if (!String(y[field] ?? "").trim()) { y = { ...y, [field]: val }; }
        } else if (kind === "opt") {
          if (y.opts.some((o) => o.id === id && !o[`text_${f2}`].trim())) { y = { ...y, opts: y.opts.map((o) => (o.id === id ? { ...o, [`text_${f2}`]: val } : o)) }; }
        } else if (kind === "expl" && !(y.expl[id]?.[f2] ?? "").trim()) {
          y = { ...y, expl: { ...y.expl, [id]: { ...(y.expl[id] ?? emptyE), [f2]: val } } }
        }
      }
      return y;
    });
    const reason = bad && !bad.ok ? bad.reason : null;
    setTr({ busy: false, n, msg: reason ? (reason === "quota" ? "q.trQuota" : reason === "config" ? "q.trConfig" : reason === "auth" ? "q.trAuth" : "q.trFail") : "q.trDone" });
  }

  return (
    <div className="space-y-4 border-4 border-orange bg-bg p-4">
      <SelectField label={t("q.type")} value={f.type} disabled={!isNew} hint={!isNew ? t("q.typeLocked") : undefined}
        onChange={(e) => setF((x) => ({ ...newForm(e.target.value), prompt_en: x.prompt_en, prompt_ar: x.prompt_ar, image_url: x.image_url, image_text: x.image_text }))}>
        {TYPES.filter((x) => (isNew || x === f.type) && !(isPart && x === "multipart")).map((x) => <option key={x} value={x}>{t(`q.type.${x}` as MessageKey)}</option>)}
      </SelectField>
      <div className="grid gap-3 md:grid-cols-2">
        <TextAreaField label={t("q.promptEn")} dir="ltr" value={f.prompt_en} onChange={(e) => set("prompt_en", e.target.value)} />
        <TextAreaField label={t("q.promptAr")} dir="rtl" value={f.prompt_ar} onChange={(e) => set("prompt_ar", e.target.value)} />
      </div>
      <ImageBox label={t("q.image")} value={f.image_url} onChange={(v) => set("image_url", v)} />
      {f.image_url && <TextAreaField label={t("q.imageText")} hint={t("q.imageTextHint")} dir="auto" rows={3} value={f.image_text} onChange={(e) => set("image_text", e.target.value)} />}

      {(ts === "mcq" || ts === "order_steps") && (
        <fieldset className="space-y-3">
          {ts === "order_steps" && <p className="text-muted">{t("q.orderHint")}</p>}
          {ts === "mcq" && (
            <div className="space-y-1 border-2 border-fg p-3">
              <label className="flex min-h-11 items-center gap-3 font-semibold">
                <input type="checkbox" className="h-5 w-5 accent-orange" checked={letters} onChange={(e) => toggleLetters(e.target.checked)} />{t("q.lettersOnly")}
              </label>
              {letters && <p className="text-muted">{t("q.lettersHint")}</p>}
            </div>
          )}
          {f.opts.map((o, i) => (
            <div key={o.id} className="space-y-2 border-2 border-dashed border-muted p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-bold">{ts === "mcq" ? t("q.optionN", { n: letters ? o.id.toUpperCase() : i + 1 }) : t("q.stepN", { n: i + 1 })}</p>
                <div className="flex gap-1">
                  {ts === "order_steps" && <>
                    <Button variant="secondary" aria-label={t("admin.up")} disabled={i === 0} onClick={() => moveOpt(i, -1)}>↑</Button>
                    <Button variant="secondary" aria-label={t("admin.down")} disabled={i === f.opts.length - 1} onClick={() => moveOpt(i, 1)}>↓</Button>
                  </>}
                  <Button variant="secondary" disabled={f.opts.length <= 2} onClick={() => delOpt(i)}>{t("q.remove")}</Button>
                </div>
              </div>
              {!(ts === "mcq" && letters) && (
                <div className="grid gap-3 md:grid-cols-2">
                  <TextField label={t("q.optEn")} dir="ltr" value={o.text_en} onChange={(e) => setOpt(i, "text_en", e.target.value)} />
                  <TextField label={t("q.optAr")} dir="rtl" value={o.text_ar} onChange={(e) => setOpt(i, "text_ar", e.target.value)} />
                </div>
              )}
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

      <div className="space-y-2 border-2 border-dashed border-muted p-3">
        <div className="flex flex-wrap items-center gap-3">
          <Button variant="secondary" disabled={tr.busy} aria-busy={tr.busy || undefined} onClick={() => void autoTranslate()}>{tr.busy ? t("q.trBusy") : t("q.trBtn")}</Button>
          <p className="text-small text-muted">{t("q.trHint")}</p>
        </div>
        {tr.msg && <p role="status" className="text-small font-semibold">{t(tr.msg, { n: tr.n })}</p>}
      </div>

      {warn > 0 && <p className="border-s-4 border-orange ps-3 text-small font-semibold">{t("q.warn", { n: warn })}</p>}
      {error && <Notice>{t(error)}</Notice>}
      <div className="flex gap-2">
        <Button onClick={() => onSave(f)} aria-busy={busy}>{busy ? t("auth.loading") : t("admin.save")}</Button>
        <Button variant="secondary" onClick={onCancel}>{t("profile.cancel")}</Button>
      </div>
    </div>
  );
}

const IMPORT_EXAMPLE = `1) Find f'(x) for f(x) = x^2 + 1
AR: أوجد f'(x) للدالة f(x) = x^2 + 1
A) 2x
B) x
C) 2
D) 1
Answer: A
Why A: the power rule gives 2x.
AR: قاعدة القوة بتدي 2x.
Why wrong: check the power rule again.
AR: راجع قاعدة القوة تاني.
Hint: d/dx x^n = n x^(n-1)
AR: المشتقة d/dx x^n = n x^(n-1)

2) In first-angle projection the top view is drawn above the front view.
AR: في الإسقاط من الزاوية الأولى المسقط الأفقي بيترسم فوق المسقط الأمامي.
Answer: False
Why false: it is drawn below it.
AR: بيترسم تحته.

3) The length of the line is?
AR: طول الخط يساوي؟
Answer: 12.5 mm
Why wrong: measure again with the scale.
AR: قيس تاني بالمسطرة.`;

/** One imported question -> the editor's form shape (so the normal build() validates it). */
function formFromImport(q: ImportedQuestion): QForm {
  const f = newForm(q.type);
  f.prompt_en = q.prompt.en; f.prompt_ar = q.prompt.ar; f.hint_en = q.hint.en; f.hint_ar = q.hint.ar; f.solution_en = q.solution.en; f.solution_ar = q.solution.ar;
  if (q.type === "mcq") { f.opts = (q.options ?? []).map((o) => ({ id: o.id, text_en: o.en, text_ar: o.ar })); f.correct = typeof q.correct === "string" ? q.correct : ""; }
  if (q.type === "true_false") f.correct = q.correct === false ? "false" : "true";
  if (q.type === "numeric") { f.value = typeof q.correct === "number" ? String(q.correct) : ""; f.unit = q.unit ?? ""; }
  for (const [id, v] of Object.entries(q.explanations)) f.expl[id] = { en: v.en, ar: v.ar };
  return f;
}

/** Places where only one language was given. The site shows the student's language and falls back to the other one, so each gap is a spot where the wrong language would show. */
function langGaps(q: ImportedQuestion) {
  const arabic = /[\u0600-\u06FF]/;
  const texts: { en: string; ar: string }[] = [q.prompt, q.hint, q.solution, ...Object.values(q.explanations), ...(q.options ?? [])];
  let noAr = 0, noEn = 0;
  for (const x of texts) {
    if (!x.en && !x.ar) continue;
    if (!x.ar && !/[A-Za-z]{2,}/.test(x.en)) continue; // numbers, formulas and single letters read the same in both languages
    if (!x.ar) noAr++;
    else if (!x.en || (x.en === x.ar && arabic.test(x.en))) noEn++;
  }
  return { noAr, noEn };
}

/** Paste a worksheet -> rules (no AI) turn it into questions -> the teacher checks the preview -> save all. The answer only comes from what you marked. */
function ImportPanel({ onClose, onSaveAll }: { onClose: () => void; onSaveAll: (forms: QForm[]) => Promise<{ saved: number; failed: number }> }) {
  const { t } = useI18n();
  const [text, setText] = useState("");
  const [items, setItems] = useState<ImportedQuestion[] | null>(null);
  const [state, setState] = useState<{ busy: boolean; msg: MessageKey | null; n: number }>({ busy: false, msg: null, n: 0 });

  function read() {
    const found = parseWorksheet(text);
    setItems(found.length ? found : null);
    setState({ busy: false, n: found.length, msg: found.length ? "q.impFound" : "q.impFail" });
  }
  const setCorrect = (i: number, v: string) => setItems((xs) => xs && xs.map((q, j) => (j === i ? { ...q, correct: q.type === "numeric" ? (v.trim() === "" || !Number.isFinite(Number(v.replace(",", "."))) ? null : Number(v.replace(",", "."))) : q.type === "true_false" ? v === "true" : v } : q)));

  const checked = (items ?? []).map((q) => { const b = build(formFromImport(q)); return "error" in b ? b.error : null; });
  const ready = (items ?? []).filter((q, i) => !checked[i] && q.correct !== null && q.correct !== "");

  async function saveAll() {
    if (!items || state.busy) return;
    setState({ busy: true, msg: null, n: 0 });
    const { saved, failed } = await onSaveAll(ready.map(formFromImport));
    setState({ busy: false, n: failed || saved, msg: failed ? "q.impPartial" : "q.impSaved" });
    if (!failed) { setItems(null); setText(""); }
  }

  return (
    <div className="space-y-3 border-4 border-orange bg-bg p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-h3">{t("q.impTitle")}</h3>
        <Button variant="secondary" onClick={onClose}>{t("q.impClose")}</Button>
      </div>
      <p className="text-small text-muted">{t("q.impHint")}</p>
      <TextAreaField label={t("q.impText")} dir="auto" rows={10} value={text} onChange={(e) => setText(e.target.value)} />
      <div className="flex flex-wrap gap-2">
        <Button disabled={!text.trim()} onClick={read}>{t("q.impRead")}</Button>
        <Button variant="secondary" onClick={() => setText(IMPORT_EXAMPLE)}>{t("q.impExample")}</Button>
      </div>
      {state.msg && <p role="status" className="text-small font-semibold">{t(state.msg, { n: state.n })}</p>}
      {items && (
        <>
          <ol className="space-y-3">
            {items.map((q, i) => (
              <li key={i} className="space-y-2 border-2 border-fg p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-2"><span className="font-bold" dir="ltr">{i + 1}</span><Chip>{t(`q.type.${q.type}` as MessageKey)}</Chip></span>
                  <Button variant="secondary" onClick={() => setItems((xs) => xs && xs.filter((_, j) => j !== i))}>{t("q.remove")}</Button>
                </div>
                <p dir="auto">{q.prompt.en || q.prompt.ar}</p>
                {q.prompt.ar && q.prompt.en && <p dir="rtl" className="text-muted">{q.prompt.ar}</p>}
                {q.type === "mcq" && (
                  <ul className="space-y-1">
                    {(q.options ?? []).map((o) => (
                      <li key={o.id} className="space-y-0.5">
                        <p dir="auto" className={q.correct === o.id ? "font-bold" : ""}><span dir="ltr">{o.id.toUpperCase()}.</span> {o.en || o.ar}{q.correct === o.id ? " ✓" : ""}</p>
                        {(q.explanations[o.id]?.en || q.explanations[o.id]?.ar) && <p dir="auto" className="ms-6 text-small text-muted">{q.explanations[o.id]?.en || q.explanations[o.id]?.ar}</p>}
                      </li>
                    ))}
                  </ul>
                )}
                {q.type === "mcq" && (
                  <SelectField label={t("q.impCorrect")} value={typeof q.correct === "string" ? q.correct : ""} onChange={(e) => setCorrect(i, e.target.value)}>
                    <option value="">{t("admin.choose")}</option>
                    {(q.options ?? []).map((o) => <option key={o.id} value={o.id}>{o.id.toUpperCase()}</option>)}
                  </SelectField>
                )}
                {q.type === "true_false" && (
                  <SelectField label={t("q.impCorrect")} value={q.correct === null ? "" : String(q.correct)} onChange={(e) => setCorrect(i, e.target.value)}>
                    <option value="">{t("admin.choose")}</option><option value="true">{t("sheet.true")}</option><option value="false">{t("sheet.false")}</option>
                  </SelectField>
                )}
                {q.type === "numeric" && <TextField label={t("q.impCorrect")} dir="ltr" inputMode="decimal" value={q.correct === null ? "" : String(q.correct)} onChange={(e) => setCorrect(i, e.target.value)} />}
                {(q.correct === null || q.correct === "") && <p className="border-s-4 border-orange ps-3 text-small font-semibold">{t("q.impNoCorrect")}</p>}
                {(() => { const g = langGaps(q); return (<>
                  {g.noAr > 0 && <p className="border-s-4 border-muted ps-3 text-small">{t("q.impGapAr", { n: g.noAr })}</p>}
                  {g.noEn > 0 && <p className="border-s-4 border-muted ps-3 text-small">{t("q.impGapEn", { n: g.noEn })}</p>}
                </>); })()}
                {checked[i] && <p className="border-s-4 border-orange ps-3 text-small font-semibold">{t(checked[i] as MessageKey)}</p>}
              </li>
            ))}
          </ol>
          <Button disabled={state.busy || ready.length === 0} aria-busy={state.busy || undefined} onClick={() => void saveAll()}>{state.busy ? t("auth.loading") : t("q.impSave", { n: ready.length })}</Button>
        </>
      )}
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
  const [importing, setImporting] = useState(false);

  const load = useCallback(async (sid: string) => {
    const sb = getSupabase();
    if (!sb) return setStatus("error");
    const [sh, qs, dr] = await Promise.all([
      sb.from("sheets").select("title_en").eq("id", sid).maybeSingle(),
      sb.from("questions").select("id,sheet_id,sort_order,type,prompt_en,prompt_ar,image_url,image_text,options,hint_en,hint_ar,max_attempts,linked_drawing_id,linked_step,parent_question_id").eq("sheet_id", sid).is("deleted_at", null).order("sort_order"),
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

  /** Inserts several built questions at the end of the sheet. Used by the paste-import. */
  async function saveMany(forms: QForm[]) {
    const sb = getSupabase();
    if (!sb || !sheetId) return { saved: 0, failed: forms.length };
    let order = rows.filter((r) => !r.parent_question_id).length, saved = 0, failed = 0;
    for (const form of forms) {
      const built = build(form);
      if ("error" in built) { failed++; continue; }
      const { data, error } = await sb.from("questions").insert({ ...built.q, sheet_id: sheetId, parent_question_id: null, sort_order: order + 1 }).select("id").single();
      if (error || !data) { failed++; continue; }
      order++;
      const id = (data as { id: string }).id;
      if (built.key) {
        const k = await sb.from("question_keys").upsert({ question_id: id, ...built.key }, { onConflict: "question_id" });
        if (k.error) { await sb.from("questions").update({ deleted_at: new Date().toISOString() }).eq("id", id); order--; failed++; continue; } // never leave a question without its key
      }
      saved++;
    }
    await load(sheetId);
    return { saved, failed };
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
          <Button variant="secondary" onClick={() => setImporting((v) => !v)}>{t("q.impBtn")}</Button>
          <Button onClick={() => { setErr(null); setEditing({ id: null, parent: null, form: newForm("mcq") }); }}>{t("q.new")}</Button>
        </div>
      </div>
      {importing && <ImportPanel onClose={() => setImporting(false)} onSaveAll={saveMany} />}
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
