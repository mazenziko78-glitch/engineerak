"use client";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/i18n";
import type { TreeItem } from "@/lib/sheets";
import { SignupPrompt } from "../auth/SignupPrompt";
import { Button } from "../ui/Button";
import { Markdown } from "../ui/Markdown";
import { QuestionCard, type Outcome } from "./QuestionCard";

const LETTERS = { en: "abcdefgh", ar: ["أ", "ب", "ج", "د", "هـ", "و", "ز", "ح"] } as const;

/** Multi-part question (a, b, c): each part is its own question. The whole question counts as right only if every part is. */
export function MultipartCard({ item, runId, readOnly, isLast, onDone, onNext }: {
  item: TreeItem; runId: string; readOnly: boolean; isLast: boolean; onDone: (o: Outcome) => void; onNext: () => void;
}) {
  const { t, locale } = useI18n();
  const { q, parts } = item;
  const [done, setDone] = useState<Record<string, Outcome>>({});
  const reported = useRef(false);
  const allDone = parts.every((p) => done[p.id]);

  useEffect(() => {
    if (allDone && !reported.current) {
      reported.current = true;
      onDone(parts.every((p) => done[p.id] === "correct") ? "correct" : "wrong");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allDone]);

  const prompt = locale === "ar" && q.prompt_ar ? q.prompt_ar : q.prompt_en;
  return (
    <article className="space-y-4 border-2 border-fg bg-bg p-4 md:p-6">
      <div className="space-y-3">
        <div className="text-h3 font-semibold"><Markdown text={prompt} /></div>
        {q.image_url && <img src={q.image_url} alt="" className="max-h-64 w-auto max-w-full object-contain" />}
      </div>
      {parts.map((p, i) => {
        const letter = locale === "ar" ? LETTERS.ar[i] : LETTERS.en[i];
        return (
          <section key={p.id} className="space-y-2" aria-label={t("sheet.part", { letter })}>
            <p className="text-small font-semibold uppercase tracking-[0.12em] rtl:tracking-normal">{t("sheet.part", { letter })}</p>
            <QuestionCard embedded q={p} runId={runId} readOnly={readOnly} isLast={false}
              onDone={(o) => setDone((d) => ({ ...d, [p.id]: o }))} onNext={() => undefined} />
          </section>
        );
      })}
      {readOnly && <SignupPrompt message={t("sheet.guestCheck")} />}
      {!readOnly && allDone && <Button onClick={onNext}>{isLast ? t("sheet.seeResults") : t("sheet.nextQuestion")}</Button>}
    </article>
  );
}
