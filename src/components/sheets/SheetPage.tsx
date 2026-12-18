"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useI18n } from "@/i18n";
import { setPageContext } from "@/lib/tutor";
import { useAuth } from "@/lib/auth";
import { diffKey } from "@/lib/drawings";
import { buildTree, fmtTime, getSheet, uuid, type SheetRow, type TreeItem } from "@/lib/sheets";
import { getSupabase } from "@/lib/supabase";
import { Button, ButtonLink } from "../ui/Button";
import { Chip } from "../ui/Chip";
import { DashedCube } from "../ui/DashedCube";
import { Notice } from "../ui/Field";
import { Markdown } from "../ui/Markdown";
import { Segments } from "../ui/Segments";
import { AssignmentView } from "./AssignmentView";
import { MultipartCard } from "./MultipartCard";
import { QuestionCard, type Outcome } from "./QuestionCard";

type Load =
  | { kind: "loading" } | { kind: "notfound" } | { kind: "error" }
  | { kind: "ok"; sheet: SheetRow; items: TreeItem[]; hidden: number };

/** /sheets/view/?s=<id> : Practice mode (one question per screen) or Assignment mode (answer all, submit). */
export function SheetPage() {
  const { t, locale } = useI18n();
  const { user, ready } = useAuth();
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [tries, setTries] = useState(0);
  const [index, setIndex] = useState(0);
  const [active, setActive] = useState<TreeItem[]>([]);      // questions in the current sitting
  const [universe, setUniverse] = useState<TreeItem[]>([]);  // what the score is out of
  const [forcePractice, setForcePractice] = useState(false); // an assignment sheet opened for practice
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>({});
  const [runId, setRunId] = useState(() => uuid());
  const [finished, setFinished] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const sittingStart = useRef(Date.now());

  useEffect(() => {
    let cancel = false;
    const id = new URLSearchParams(window.location.search).get("s");
    if (!id) { setLoad({ kind: "notfound" }); return; }
    setLoad({ kind: "loading" });
    getSheet(id).then((res) => {
      if (cancel) return;
      if (!res) return setLoad({ kind: "notfound" });
      const { items, hidden } = buildTree(res.questions);
      setLoad({ kind: "ok", sheet: res.sheet, items, hidden });
      setActive(items); setUniverse(items);
      sittingStart.current = Date.now();
    }).catch(() => { if (!cancel) setLoad({ kind: "error" }); });
    return () => { cancel = true; };
  }, [tries]);

  // Tell the AI tutor which sheet this is (merged into every "Why is this wrong?" request).
  const tutorTitle = load.kind === "ok" ? (locale === "ar" && load.sheet.title_ar ? load.sheet.title_ar : load.sheet.title_en) : null;
  useEffect(() => {
    if (!tutorTitle) return;
    setPageContext({ pageType: "sheet", title: tutorTitle });
    return () => setPageContext({});
  }, [tutorTitle]);

  // Practice mode: save the sheet score when a sitting ends (answers were already saved by check_answer).
  useEffect(() => {
    const sb = getSupabase();
    if (!finished || forcePractice || !sb || !user || load.kind !== "ok") return;
    const all = load.items;
    const right = all.filter((it) => outcomes[it.q.id] === "correct").length;
    void sb.from("progress").upsert(
      { user_id: user.id, item_type: "sheet", item_id: load.sheet.id, last_step: all.length, status: "completed", score: Math.round((100 * right) / Math.max(all.length, 1)) },
      { onConflict: "user_id,item_type,item_id" },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished]);

  const wrap = (children: ReactNode) => <div className="mx-auto max-w-2xl space-y-4 px-4 py-8">{children}</div>;
  if (!ready || load.kind === "loading") return wrap(<Notice dashed>{t("auth.loading")}</Notice>);
  if (load.kind === "notfound") {
    return wrap(
      <div className="flex flex-col items-center gap-4 border-2 border-dashed border-muted bg-bg p-8 text-center">
        <DashedCube /><h1 className="text-h2">{t("sheet.notFound")}</h1>
        <ButtonLink href="/sheets/">{t("sheet.back")}</ButtonLink>
      </div>,
    );
  }
  if (load.kind === "error") return wrap(<><Notice>{t("lib.error")}</Notice><Button onClick={() => setTries((n) => n + 1)}>{t("lib.retry")}</Button></>);

  const { sheet, items, hidden } = load;
  const pick = (en?: string | null, ar?: string | null) => (locale === "ar" && ar ? ar : en ?? "");
  const signedIn = !!user;
  const assignment = sheet.mode === "assignment" && !forcePractice;

  const newSitting = (list: TreeItem[], clear: boolean) => {
    setActive(list); setIndex(0); setRunId(uuid()); setFinished(false);
    if (clear) { setOutcomes({}); setElapsed(0); }
    sittingStart.current = Date.now();
  };
  const practiceThese = (list: TreeItem[]) => { setForcePractice(true); setUniverse(list); newSitting(list, true); };
  const next = () => {
    if (index < active.length - 1) setIndex(index + 1);
    else { setElapsed((e) => e + Date.now() - sittingStart.current); setFinished(true); }
  };

  const header = (
    <div className="space-y-3">
      <Link href="/sheets/" className="inline-flex min-h-11 items-center text-link underline underline-offset-4">{t("sheet.back")}</Link>
      <h1 className="text-h2 md:text-h1">{pick(sheet.title_en, sheet.title_ar)}</h1>
      <div className="flex flex-wrap gap-2">
        <Chip variant="solid">{t(assignment ? "sheet.mode.assignment" : "sheet.mode.practice")}</Chip>
        <Chip>{diffKey[sheet.difficulty] ? t(diffKey[sheet.difficulty]) : sheet.difficulty}</Chip>
      </div>
      {assignment && <p className="text-muted">{t("sheet.assignmentIntro")}</p>}
      {hidden > 0 && <p className="text-small text-muted">{t("sheet.hiddenTypes", { n: hidden })}</p>}
    </div>
  );

  if (items.length === 0) return wrap(<>{header}<Notice dashed>{t("sheet.noQuestions")}</Notice></>);

  const card = (it: TreeItem, readOnly: boolean, isLast: boolean, onDone: (o: Outcome) => void, onNext: () => void) =>
    it.parts.length
      ? <MultipartCard key={`${it.q.id}-${runId}`} item={it} runId={runId} readOnly={readOnly} isLast={isLast} onDone={onDone} onNext={onNext} />
      : <QuestionCard key={`${it.q.id}-${runId}`} q={it.q} runId={runId} readOnly={readOnly} isLast={isLast} onDone={onDone} onNext={onNext} />;

  // ---------- assignment mode ----------
  if (assignment) {
    return wrap(
      <>
        {header}
        {signedIn
          ? <AssignmentView sheetId={sheet.id} items={items} onPractice={practiceThese} />
          : card(items[0], true, false, () => undefined, () => undefined) /* guests: first question only */}
      </>,
    );
  }

  // ---------- practice results ----------
  if (finished) {
    const right = universe.filter((it) => outcomes[it.q.id] === "correct").length;
    const wrong = universe.filter((it) => outcomes[it.q.id] !== "correct");
    const line = t("sheet.scoreLine", { n: right, total: universe.length });
    return wrap(
      <>
        {header}
        <section aria-labelledby="res" className="space-y-4 border-2 border-fg bg-bg p-5">
          <Chip variant="solid">{t("sheet.results")}</Chip>
          <h2 id="res" className="text-h1">{line}</h2>
          <Segments total={universe.length} current={right} label={line} />
          <p className="text-muted">{t("sheet.time", { time: fmtTime(elapsed) })}</p>
          {wrong.length === 0 ? <p className="font-semibold">{t("sheet.allCorrect")}</p> : (
            <div className="space-y-2">
              <h3 className="text-h3">{t("sheet.review")}</h3>
              <ul className="space-y-2">
                {wrong.map((it) => <li key={it.q.id} className="border-s-4 border-orange ps-3"><Markdown text={pick(it.q.prompt_en, it.q.prompt_ar)} /></li>)}
              </ul>
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {wrong.length > 0 && <Button onClick={() => newSitting(wrong, false)}>{t("sheet.retryWrong")}</Button>}
            <Button variant="secondary" onClick={() => newSitting(universe, true)}>{t("sheet.restart")}</Button>
          </div>
        </section>
      </>,
    );
  }

  // ---------- practice: one question per screen ----------
  const it = active[index];
  const label = t("sheet.question", { n: index + 1, total: active.length });
  return wrap(
    <>
      {header}
      <Segments total={active.length} current={index + 1} label={label} />
      <p className="font-semibold">{label}</p>
      {card(it, !signedIn, index === active.length - 1, (o) => setOutcomes((prev) => ({ ...prev, [it.q.id]: o })), next)}
    </>,
  );
}
