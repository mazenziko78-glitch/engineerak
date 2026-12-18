"use client";
import { useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useI18n, type MessageKey } from "@/i18n";
import type { Drawing } from "@/lib/drawing/schema";
import { getDrawingById } from "@/lib/drawings";
import { checkAnswer, normalizeNumber, type CheckResult, type QuestionRow } from "@/lib/sheets";
import { getSupabase } from "@/lib/supabase";
import { SignupPrompt } from "../auth/SignupPrompt";
import { Button } from "../ui/Button";
import { Notice } from "../ui/Field";
import { Markdown } from "../ui/Markdown";
import type { ChoiceItem, ChoiceMark } from "./ChoiceGroup";
import { AnswerInput, FeedbackBlocks, answerLabel, initialAnswer, isAnswered, toPayload, type Answer } from "./answers";

function Loading() {
  const { t } = useI18n();
  return <Notice dashed>{t("auth.loading")}</Notice>;
}
// Only drawing self-check questions need the viewer, so it loads on demand.
const StepViewer = dynamic(() => import("../drawing/StepViewer").then((m) => m.StepViewer), { ssr: false, loading: () => <Loading /> });

export type Outcome = "correct" | "wrong";
interface Props {
  q: QuestionRow;
  /** One id per sitting; the database counts attempts inside it. */
  runId: string;
  /** Guests can read the question but not check it. */
  readOnly: boolean;
  isLast: boolean;
  /** Part of a multi-part question: lighter frame, no Next button. */
  embedded?: boolean;
  onDone: (outcome: Outcome) => void;
  onNext: () => void;
}
type Solution = { kind: "idle" } | { kind: "loading" } | { kind: "ok"; drawing: Drawing } | { kind: "none" };

/** One question with the full practice flow: Check, why-wrong, hint, try again, then reveal. */
export function QuestionCard({ q, runId, readOnly, isLast, embedded = false, onDone, onNext }: Props) {
  const { t, locale } = useI18n();
  const pick = (en?: string | null, ar?: string | null) => (locale === "ar" && ar ? ar : en ?? "");
  const [value, setValue] = useState<Answer>(() => initialAnswer(q));
  const [phase, setPhase] = useState<"answering" | "wrong" | "done">("answering");
  const [result, setResult] = useState<CheckResult | null>(null);
  const [wrongChoice, setWrongChoice] = useState<Answer>(null);
  const [wasWrong, setWasWrong] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errKey, setErrKey] = useState<MessageKey | null>(null);
  const [drawingSlug, setDrawingSlug] = useState<string | null>(null);
  const [sol, setSol] = useState<Solution>({ kind: "idle" });
  const start = useRef(Date.now());

  const isDrawing = q.type === "drawing";
  const numeric = q.type === "numeric";
  const canCheck = isAnswered(q, value);
  const correctValue = result?.revealed ? result.correct_answer?.value : undefined;
  const mark = (it: ChoiceItem): ChoiceMark => {
    if (phase === "done" && correctValue !== undefined && it.value === correctValue) return "correct";
    if (phase !== "answering" && wrongChoice !== null && it.value === wrongChoice) return "wrong";
    if (phase === "answering" && it.value === value) return "selected";
    return null;
  };

  function finish(o: Outcome) {
    setPhase("done");
    onDone(o);
    if (q.linked_drawing_id) {
      void getSupabase()?.from("drawings").select("slug").eq("id", q.linked_drawing_id).maybeSingle()
        .then(({ data }) => setDrawingSlug((data as { slug: string } | null)?.slug ?? null));
    }
  }

  async function grade(answer: unknown, chosen: Answer) {
    if (busy) return;
    setErrKey(null);
    setBusy(true);
    const res = await checkAnswer({ questionId: q.id, answer, runId, timeMs: Date.now() - start.current });
    setBusy(false);
    if (!res.ok) return setErrKey(res.key);
    setResult(res.result);
    if (res.result.is_correct) return finish("correct");
    setWrongChoice(chosen);
    setWasWrong(true);
    if (res.result.revealed) finish("wrong"); // last attempt used (a drawing self-check always ends here)
    else setPhase("wrong");
  }
  const check = () => {
    if (!canCheck) return;
    if (numeric && normalizeNumber(String(value)) === null) return setErrKey("sheet.enterNumber");
    void grade(toPayload(q, value), value);
  };

  async function showAnswer() {
    if (busy) return;
    setErrKey(null);
    setBusy(true);
    const res = await checkAnswer({ questionId: q.id, runId, showAnswer: true });
    setBusy(false);
    if (!res.ok) return setErrKey(res.key);
    setResult(res.result);
    finish("wrong");
  }

  function tryAgain() {
    setValue(numeric ? "" : q.type === "order_steps" ? value : null); // keep the order so they can adjust it
    setWrongChoice(null);
    setErrKey(null);
    setPhase("answering");
  }

  async function openSolution() {
    if (!q.linked_drawing_id) return setSol({ kind: "none" });
    setSol({ kind: "loading" });
    try {
      const res = await getDrawingById(q.linked_drawing_id);
      setSol(res?.drawing ? { kind: "ok", drawing: res.drawing } : { kind: "none" });
    } catch { setSol({ kind: "none" }); }
  }

  const prompt = pick(q.prompt_en, q.prompt_ar);
  const Wrapper = embedded ? "div" : "article";
  return (
    <Wrapper className={`space-y-4 border-2 border-fg bg-bg ${embedded ? "p-3" : "p-4 md:p-6"}`}>
      <div className="space-y-3">
        <div className="text-h3 font-semibold"><Markdown text={prompt} /></div>
        {q.image_url && <img src={q.image_url} alt="" className="max-h-64 w-auto max-w-full object-contain" />}
      </div>

      {isDrawing ? (
        <div className="space-y-3">
          <p className="text-muted">{t("sheet.drawPrompt")}</p>
          {sol.kind === "idle" && !readOnly && <Button variant="secondary" onClick={openSolution}>{t("sheet.openSolution")}</Button>}
          {sol.kind === "loading" && <Loading />}
          {sol.kind === "none" && <Notice dashed>{t("sheet.noDrawingLinked")}</Notice>}
          {sol.kind === "ok" && <StepViewer drawing={sol.drawing} compact tutor limitGuests={false} />}
        </div>
      ) : (
        <AnswerInput q={q} value={value} onChange={setValue} disabled={phase !== "answering" || readOnly} mark={mark}
          error={errKey === "sheet.enterNumber" ? t(errKey) : null} unit={result?.unit} onEnter={check}
          revealOrder={q.type === "order_steps" && phase === "done" && Array.isArray(correctValue) ? (correctValue as string[]) : undefined} />
      )}

      <div aria-live="polite" className="space-y-3">
        <FeedbackBlocks q={q} result={result} wasWrong={wasWrong} drawingSlug={phase === "done" ? drawingSlug : null}
          studentAnswer={answerLabel(q, wrongChoice, t, locale)} />
        {errKey && errKey !== "sheet.enterNumber" && <Notice>{t(errKey)}</Notice>}
      </div>

      {readOnly ? (
        !embedded && <SignupPrompt message={t("sheet.guestCheck")} />
      ) : isDrawing ? (
        <div className="flex flex-wrap gap-2">
          {phase === "answering" && sol.kind !== "idle" && sol.kind !== "loading" && (
            <>
              <Button onClick={() => void grade({ value: "got_it" }, null)} disabled={busy}>{t("sheet.gotIt")}</Button>
              <Button variant="secondary" onClick={() => void grade({ value: "not_yet" }, null)} disabled={busy}>{t("sheet.notYet")}</Button>
            </>
          )}
          {phase === "done" && !embedded && <Button onClick={onNext}>{isLast ? t("sheet.seeResults") : t("sheet.nextQuestion")}</Button>}
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {phase === "answering" && <Button onClick={check} disabled={!canCheck || busy} aria-busy={busy}>{t("sheet.check")}</Button>}
          {phase === "wrong" && <Button onClick={tryAgain}>{t("sheet.tryAgain")}</Button>}
          {phase !== "done" && <Button variant="secondary" onClick={showAnswer} disabled={busy}>{t("sheet.showAnswer")}</Button>}
          {phase === "done" && !embedded && <Button onClick={onNext}>{isLast ? t("sheet.seeResults") : t("sheet.nextQuestion")}</Button>}
        </div>
      )}
    </Wrapper>
  );
}
