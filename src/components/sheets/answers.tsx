"use client";
import { useRef, useState, type PointerEvent } from "react";
import Link from "next/link";
import { useI18n } from "@/i18n";
import { normalizeNumber, parseOptions, type CheckResult, type QuestionRow } from "@/lib/sheets";
import type { TutorContext } from "@/lib/tutor";
import { TextField } from "../ui/Field";
import { Markdown } from "../ui/Markdown";
import { WhyWrongButton } from "../tutor/TutorButtons";
import { ChoiceGroup, type ChoiceItem, type ChoiceMark, type ChoiceValue } from "./ChoiceGroup";

/** What a student has entered. numeric = text, order_steps = ids in the chosen order. */
export type Answer = ChoiceValue | string[] | null;
const small = "text-small font-semibold uppercase tracking-[0.12em] rtl:tracking-normal";

function shuffled(ids: string[]): string[] {
  if (ids.length < 2) return ids;
  let out = ids;
  for (let tries = 0; tries < 6; tries++) { // never start in the authored order (it is often the right one)
    out = [...ids];
    for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
    if (out.join() !== ids.join()) break;
  }
  return out;
}
export function initialAnswer(q: QuestionRow): Answer {
  if (q.type === "numeric") return "";
  if (q.type === "order_steps") return shuffled(parseOptions(q.options).map((o) => o.id));
  return null;
}
export function isAnswered(q: QuestionRow, v: Answer): boolean {
  if (q.type === "numeric") return typeof v === "string" && normalizeNumber(v) !== null;
  if (q.type === "order_steps") return Array.isArray(v) && v.length > 0;
  return v !== null;
}
export const toPayload = (q: QuestionRow, v: Answer) => ({ value: q.type === "numeric" ? normalizeNumber(String(v)) : v });

export function choiceItems(q: QuestionRow, t: (k: "sheet.true" | "sheet.false") => string, locale: string): ChoiceItem[] {
  if (q.type === "true_false") return [{ key: "t", value: true, label: t("sheet.true") }, { key: "f", value: false, label: t("sheet.false") }];
  return parseOptions(q.options).map((o) => ({ key: o.id, value: o.id, label: (locale === "ar" && o.text_ar ? o.text_ar : o.text_en) ?? o.id, image: o.image_url }));
}

/** Readable text for an answer value (what the student chose / the revealed key), for the AI tutor. Undefined if empty. */
export function answerLabel(q: QuestionRow, v: unknown, t: (k: "sheet.true" | "sheet.false") => string, locale: string): string | undefined {
  if (v === null || v === undefined || v === "") return undefined;
  const opts = parseOptions(q.options);
  const optText = (id: string) => { const o = opts.find((x) => x.id === id); return (locale === "ar" && o?.text_ar ? o.text_ar : o?.text_en) ?? id; };
  if (q.type === "order_steps") return Array.isArray(v) ? v.map((id) => optText(String(id))).join(" → ") : undefined;
  if (q.type === "true_false") return typeof v === "boolean" ? t(v ? "sheet.true" : "sheet.false") : undefined;
  if (q.type === "mcq") return typeof v === "string" ? optText(v) : undefined;
  return String(v).trim() || undefined;
}

/** Order the steps: drag the handle, or use the arrow buttons (keyboard and touch friendly). */
function OrderInput({ q, value, onChange, disabled, revealOrder }: { q: QuestionRow; value: Answer; onChange: (v: Answer) => void; disabled: boolean; revealOrder?: string[] }) {
  const { t, locale } = useI18n();
  const opts = parseOptions(q.options);
  const label = (id: string) => { const o = opts.find((x) => x.id === id); return (locale === "ar" && o?.text_ar ? o.text_ar : o?.text_en) ?? id; };
  const order = Array.isArray(value) ? value : [];
  const refs = useRef<(HTMLLIElement | null)[]>([]);
  const [drag, setDrag] = useState<number | null>(null);

  const move = (from: number, to: number) => {
    if (to < 0 || to >= order.length || from === to) return;
    const next = [...order];
    const [m] = next.splice(from, 1);
    next.splice(to, 0, m);
    onChange(next);
  };
  const onMove = (e: PointerEvent<HTMLOListElement>) => {
    if (drag === null) return;
    let target = order.length - 1;
    for (let i = 0; i < order.length; i++) {
      const r = refs.current[i]?.getBoundingClientRect();
      if (r && e.clientY < r.top + r.height / 2) { target = i; break; }
    }
    if (target !== drag) { move(drag, target); setDrag(target); }
  };
  const btn = "inline-flex h-11 w-11 shrink-0 items-center justify-center border-2 border-fg font-semibold hover:bg-fg hover:text-bg disabled:opacity-40";

  return (
    <div className="space-y-3">
      <p className="text-small text-muted">{t("sheet.orderHint")}</p>
      <ol className="space-y-2" onPointerMove={onMove} onPointerUp={() => setDrag(null)} onPointerCancel={() => setDrag(null)}>
        {order.map((id, i) => (
          <li key={id} ref={(el) => { refs.current[i] = el; }} className={`flex items-center gap-2 bg-bg p-2 ${drag === i ? "border-4 border-orange" : "border-2 border-fg"}`}>
            <span role="img" aria-label={t("sheet.dragHandle")} title={t("sheet.dragHandle")}
              onPointerDown={(e) => { if (disabled) return; e.currentTarget.closest("ol")?.setPointerCapture(e.pointerId); setDrag(i); }}
              className={`${btn} touch-none ${disabled ? "opacity-40" : "cursor-grab"}`}>≡</span>
            <span className="w-6 shrink-0 text-center font-bold">{i + 1}</span>
            <span className="flex-1">{label(id)}</span>
            <button type="button" disabled={disabled || i === 0} onClick={() => move(i, i - 1)} aria-label={t("sheet.moveUp", { item: label(id) })} className={btn}>↑</button>
            <button type="button" disabled={disabled || i === order.length - 1} onClick={() => move(i, i + 1)} aria-label={t("sheet.moveDown", { item: label(id) })} className={btn}>↓</button>
          </li>
        ))}
      </ol>
      {revealOrder && (
        <div className="border-4 border-ok bg-bg p-3">
          <p className={small}>{t("sheet.correctOrder")}</p>
          <ol className="mt-2 list-decimal space-y-1 ps-6">{revealOrder.map((id) => <li key={id}>{label(id)}</li>)}</ol>
        </div>
      )}
    </div>
  );
}

/** The answer area for mcq, true/false, numeric and order-steps. Drawing questions have their own UI. */
export function AnswerInput({ q, value, onChange, disabled, mark, error, unit, revealOrder, onEnter }: {
  q: QuestionRow; value: Answer; onChange: (v: Answer) => void; disabled: boolean;
  mark?: (item: ChoiceItem) => ChoiceMark; error?: string | null; unit?: string | null; revealOrder?: string[]; onEnter?: () => void;
}) {
  const { t, locale } = useI18n();
  if (q.type === "numeric") {
    return <TextField label={t("sheet.yourNumber")} dir="ltr" inputMode="decimal" autoComplete="off" disabled={disabled}
      value={typeof value === "string" ? value : ""} onChange={(e) => onChange(e.target.value)} hint={unit ?? undefined} error={error}
      onKeyDown={(e) => { if (e.key === "Enter") onEnter?.(); }} />;
  }
  if (q.type === "order_steps") return <OrderInput q={q} value={value} onChange={onChange} disabled={disabled} revealOrder={revealOrder} />;
  const items = choiceItems(q, t, locale);
  const legend = (locale === "ar" && q.prompt_ar ? q.prompt_ar : q.prompt_en);
  const chosen = typeof value === "string" || typeof value === "boolean" ? value : null;
  return <ChoiceGroup legend={legend} items={items} selected={chosen} onSelect={onChange} disabled={disabled} mark={mark ?? ((it) => (it.value === chosen ? "selected" : null))} />;
}

/** Verdict + why, hint, attempts left, and (once revealed) the correct answer, worked solution and drawing link. */
export function FeedbackBlocks({ q, result, wasWrong, drawingSlug, studentAnswer }: { q: QuestionRow; result: CheckResult | null; wasWrong: boolean; drawingSlug: string | null; studentAnswer?: string }) {
  const { t, locale } = useI18n();
  const pick = (en?: string | null, ar?: string | null) => (locale === "ar" && ar ? ar : en ?? "");
  if (!result) return null;
  const good = result.is_correct === true;
  const checked = result.is_correct !== null;
  const explanation = pick(result.explanation?.en, result.explanation?.ar);
  const solution = pick(result.solution_en, result.solution_ar);
  const hint = pick(q.hint_en, q.hint_ar);

  // Context for the AI tutor: ONLY what the student has already been shown. The answer key is included only once revealed.
  const optionTexts = q.type === "numeric" || q.type === "drawing" ? undefined : choiceItems(q, t, locale).map((i) => i.label);
  const unit = result.unit ? ` ${result.unit}` : "";
  const revealedKey = result.revealed ? answerLabel(q, result.correct_answer?.value, t, locale) : undefined;
  const tutorContext: TutorContext = {
    pageType: "sheet",
    questionType: q.type as TutorContext["questionType"],
    question: pick(q.prompt_en, q.prompt_ar),
    options: optionTexts,
    studentAnswer: studentAnswer ? `${studentAnswer}${q.type === "numeric" ? unit : ""}` : undefined,
    attempt: result.attempt_number > 0 ? `${result.attempt_number} / ${q.max_attempts}` : undefined,
    explanationShown: explanation || undefined,
    hintShown: wasWrong && !good && hint ? hint : undefined,
    revealedAnswer: revealedKey ? `${revealedKey}${q.type === "numeric" ? unit : ""}` : undefined,
    revealedSolution: result.revealed && solution ? solution : undefined,
  };
  return (
    <div className="space-y-3">
      {checked && (
        <div role="status" className={`space-y-2 border-4 bg-bg p-4 ${good ? "border-ok" : "border-orange"}`}>
          <p className="text-h3 font-bold">{good ? t("sheet.correct") : t("sheet.notQuite")}</p>
          {explanation && (<><p className={small}>{good ? t("sheet.whyRight") : t("sheet.whyWrong")}</p><Markdown text={explanation} /></>)}
          {!good && q.type !== "drawing" && <WhyWrongButton context={tutorContext} />}
        </div>
      )}
      {wasWrong && !good && hint && (
        <div className="border-2 border-dashed border-muted p-3"><p className={small}>{t("sheet.hint")}</p><Markdown text={hint} /></div>
      )}
      {!result.revealed && <p className="text-small text-muted">{t("sheet.attemptsLeft", { n: result.attempts_left })}</p>}
      {result.revealed && (
        <div className="space-y-3 border-2 border-fg p-4">
          {q.type === "numeric" && result.correct_answer?.value !== undefined && (
            <p><span className={small}>{t("sheet.rightAnswer")}</span><br />
              <span dir="ltr" className="text-h3 font-bold">{String(result.correct_answer.value)} {result.unit ?? ""}{result.tolerance ? ` (± ${result.tolerance})` : ""}</span></p>
          )}
          {solution && (<><p className={small}>{t("sheet.solution")}</p><Markdown text={solution} /></>)}
          {drawingSlug && (
            <Link href={`/drawings/view/?d=${encodeURIComponent(drawingSlug)}${q.linked_step ? `&step=${q.linked_step}` : ""}`} className="inline-flex min-h-11 items-center text-link underline underline-offset-4">
              {t("sheet.openDrawing")}
            </Link>
          )}
        </div>
      )}
    </div>
  );
}
