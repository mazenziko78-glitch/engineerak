"use client";
import { useRef, useState } from "react";
import { useI18n, type MessageKey } from "@/i18n";
import { useAuth } from "@/lib/auth";
import { checkAnswer, fmtTime, GRADED_TYPES, uuid, type CheckResult, type QuestionRow, type TreeItem } from "@/lib/sheets";
import { getSupabase } from "@/lib/supabase";
import { Button } from "../ui/Button";
import { Chip } from "../ui/Chip";
import { Notice } from "../ui/Field";
import { Markdown } from "../ui/Markdown";
import { Segments } from "../ui/Segments";
import type { ChoiceItem, ChoiceMark } from "./ChoiceGroup";
import { QuestionCard } from "./QuestionCard";
import { AnswerInput, FeedbackBlocks, answerLabel, initialAnswer, isAnswered, toPayload, type Answer } from "./answers";

const leavesOf = (it: TreeItem) => (it.parts.length ? it.parts : [it.q]);
const LETTERS = { en: "abcdefgh", ar: ["أ", "ب", "ج", "د", "هـ", "و", "ز", "ح"] } as const;

/**
 * Assignment mode: answer everything, press Submit, then see the score and every explanation.
 * Grading still goes through check_answer (one call per question); the answer key never reaches the browser early.
 * Drawing questions are self-checks, so they appear after the results.
 */
export function AssignmentView({ sheetId, items, onPractice }: { sheetId: string; items: TreeItem[]; onPractice: (items: TreeItem[]) => void }) {
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const pick = (en?: string | null, ar?: string | null) => (locale === "ar" && ar ? ar : en ?? "");
  const allLeaves = items.flatMap(leavesOf);
  const gradable = allLeaves.filter((q) => GRADED_TYPES.has(q.type));
  const drawings = allLeaves.filter((q) => q.type === "drawing");

  const [answers, setAnswers] = useState<Record<string, Answer>>(() => Object.fromEntries(gradable.map((q) => [q.id, initialAnswer(q)])));
  const [phase, setPhase] = useState<"answering" | "grading" | "review">("answering");
  const [results, setResults] = useState<Record<string, CheckResult>>({});
  const [skipped, setSkipped] = useState<Record<string, true>>({});
  const [errKey, setErrKey] = useState<MessageKey | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [drawRun] = useState(() => uuid());
  const start = useRef(Date.now());

  const answeredCount = gradable.filter((q) => isAnswered(q, answers[q.id])).length;

  async function submit() {
    setErrKey(null);
    setPhase("grading");
    const runId = uuid(); // a fresh sitting, so a failed submit can safely be retried
    const out: Record<string, CheckResult> = {};
    const skip: Record<string, true> = {};
    for (const q of gradable) {
      const has = isAnswered(q, answers[q.id]);
      const res = has
        ? await checkAnswer({ questionId: q.id, answer: toPayload(q, answers[q.id]), runId })
        : await checkAnswer({ questionId: q.id, runId, showAnswer: true });
      if (!res.ok) { setErrKey(res.key); setPhase("answering"); return; }
      let r = res.result;
      if (!has) skip[q.id] = true;
      if (r.is_correct !== true && !r.revealed) { // wrong, but attempts remain: fetch the solution for the review (no attempt recorded)
        const rev = await checkAnswer({ questionId: q.id, runId, showAnswer: true });
        if (rev.ok) r = { ...r, revealed: true, correct_answer: rev.result.correct_answer, solution_en: rev.result.solution_en, solution_ar: rev.result.solution_ar, unit: rev.result.unit, tolerance: rev.result.tolerance };
      }
      out[q.id] = r;
    }
    const ms = Date.now() - start.current;
    setResults(out); setSkipped(skip); setElapsed(ms); setPhase("review");
    const sb = getSupabase();
    const right = gradable.filter((q) => out[q.id]?.is_correct === true).length;
    if (sb && user && gradable.length) {
      void sb.from("progress").upsert(
        { user_id: user.id, item_type: "sheet", item_id: sheetId, last_step: gradable.length, status: "completed", score: Math.round((100 * right) / gradable.length) },
        { onConflict: "user_id,item_type,item_id" },
      );
    }
  }

  const setAnswer = (id: string) => (v: Answer) => setAnswers((a) => ({ ...a, [id]: v }));
  const partLabel = (i: number) => t("sheet.part", { letter: locale === "ar" ? LETTERS.ar[i] : LETTERS.en[i] });
  const small = "text-small font-semibold uppercase tracking-[0.12em] rtl:tracking-normal";

  // ---------- one leaf question: answering or review ----------
  function renderLeaf(q: QuestionRow) {
    const prompt = pick(q.prompt_en, q.prompt_ar);
    if (q.type === "drawing") return <div className="space-y-1"><div className="font-semibold"><Markdown text={prompt} /></div><p className="text-small text-muted">{t("sheet.drawPrompt")}</p></div>;
    if (phase !== "review") {
      return (
        <div className="space-y-3">
          <div className="font-semibold"><Markdown text={prompt} /></div>
          {q.image_url && <img src={q.image_url} alt="" className="max-h-64 w-auto max-w-full object-contain" />}
          <AnswerInput q={q} value={answers[q.id]} onChange={setAnswer(q.id)} disabled={phase === "grading"} />
        </div>
      );
    }
    const r = results[q.id];
    const chosen = typeof answers[q.id] === "string" || typeof answers[q.id] === "boolean" ? answers[q.id] : null;
    const correctValue = r?.correct_answer?.value;
    const mark = (it: ChoiceItem): ChoiceMark => {
      if (correctValue !== undefined && it.value === correctValue) return "correct";
      if (!skipped[q.id] && r?.is_correct !== true && it.value === chosen) return "wrong";
      return null;
    };
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="font-semibold"><Markdown text={prompt} /></div>
          {skipped[q.id] ? <Chip>{t("sheet.notAnswered")}</Chip> : <Chip variant={r?.is_correct ? "solid" : "outline"}>{r?.is_correct ? t("sheet.correct") : t("sheet.notQuite")}</Chip>}
        </div>
        {q.image_url && <img src={q.image_url} alt="" className="max-h-64 w-auto max-w-full object-contain" />}
        <AnswerInput q={q} value={answers[q.id]} onChange={() => undefined} disabled mark={mark}
          revealOrder={q.type === "order_steps" && Array.isArray(correctValue) ? (correctValue as string[]) : undefined} />
        <FeedbackBlocks q={q} result={r ?? null} wasWrong={r?.is_correct !== true} drawingSlug={null}
          studentAnswer={skipped[q.id] ? undefined : answerLabel(q, answers[q.id], t, locale)} />
      </div>
    );
  }

  const list = (
    <ol className="space-y-4">
      {items.map((it, i) => (
        <li key={it.q.id}>
          <article className="space-y-4 border-2 border-fg bg-bg p-4 md:p-6">
            <p className={small}>{t("sheet.question", { n: i + 1, total: items.length })}</p>
            {it.parts.length ? (
              <>
                <div className="text-h3 font-semibold"><Markdown text={pick(it.q.prompt_en, it.q.prompt_ar)} /></div>
                {it.parts.map((p, j) => <section key={p.id} className="space-y-2 border-s-4 border-line ps-3"><p className={small}>{partLabel(j)}</p>{renderLeaf(p)}</section>)}
              </>
            ) : renderLeaf(it.q)}
          </article>
        </li>
      ))}
    </ol>
  );

  if (phase !== "review") {
    return (
      <div className="space-y-4">
        {list}
        <div className="sticky bottom-16 z-10 flex flex-wrap items-center gap-3 border-2 border-fg bg-bg p-3 md:bottom-0">
          <Button onClick={submit} disabled={phase === "grading"} aria-busy={phase === "grading"}>{phase === "grading" ? t("sheet.grading") : t("sheet.submit")}</Button>
          <span className="text-small text-muted">{t("sheet.answered", { n: answeredCount, total: gradable.length })}</span>
        </div>
        {errKey && <Notice>{t(errKey)}</Notice>}
      </div>
    );
  }

  const right = gradable.filter((q) => results[q.id]?.is_correct === true).length;
  const missed = items.filter((it) => leavesOf(it).some((l) => GRADED_TYPES.has(l.type) && results[l.id]?.is_correct !== true));
  const title = t("sheet.scoreLine", { n: right, total: gradable.length });
  return (
    <div className="space-y-6">
      <section aria-labelledby="asg-res" className="space-y-4 border-2 border-fg bg-bg p-5">
        <Chip variant="solid">{t("sheet.results")}</Chip>
        <h2 id="asg-res" className="text-h1">{title}</h2>
        {gradable.length > 0 && <Segments total={gradable.length} current={right} label={title} />}
        <p className="text-muted">{t("sheet.time", { time: fmtTime(elapsed) })}</p>
        {missed.length === 0 ? <p className="font-semibold">{t("sheet.allCorrect")}</p>
          : <Button onClick={() => onPractice(missed)}>{t("sheet.practiceMissed")}</Button>}
      </section>
      {list}
      {drawings.length > 0 && (
        <section className="space-y-3">
          <h2 className="border-b-2 border-fg pb-2 text-h3">{t("sheet.drawingChecks")}</h2>
          {drawings.map((q) => <QuestionCard key={q.id} embedded q={q} runId={drawRun} readOnly={false} isLast onDone={() => undefined} onNext={() => undefined} />)}
        </section>
      )}
    </div>
  );
}
