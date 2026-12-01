"use client";
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useI18n } from "@/i18n";
import { useAuth } from "@/lib/auth";
import { getLessonTree, playlistsFor, type LessonTree } from "@/lib/lessons";
import { Button, ButtonLink } from "../ui/Button";
import { Chip } from "../ui/Chip";
import { DashedCube } from "../ui/DashedCube";
import { Notice } from "../ui/Field";
import { useDone } from "./useDone";

/** /lessons/subject/?s=<id> : each teacher's playlist for the subject, in order, with progress and Continue. */
export function SubjectPage() {
  const { t, locale } = useI18n();
  const { configured, ready } = useAuth();
  const done = useDone();
  const [tree, setTree] = useState<LessonTree | null>(null);
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");
  const [tries, setTries] = useState(0);
  const [subjectId, setSubjectId] = useState<string | null>(null);

  useEffect(() => {
    setSubjectId(new URLSearchParams(window.location.search).get("s"));
    if (!configured) return;
    setStatus("loading");
    getLessonTree().then((x) => { setTree(x); setStatus("ok"); }).catch(() => setStatus("error"));
  }, [configured, tries]);

  const wrap = (c: ReactNode) => <div className="mx-auto max-w-3xl space-y-6 px-4 py-8">{c}</div>;
  if (!configured) return wrap(<Notice dashed>{t("auth.error.notConfigured")}</Notice>);
  if (!ready || status === "loading") return wrap(<Notice dashed>{t("auth.loading")}</Notice>);
  if (status === "error" || !tree) return wrap(<div className="space-y-3"><Notice>{t("lib.error")}</Notice><Button onClick={() => setTries((n) => n + 1)}>{t("lib.retry")}</Button></div>);

  const subject = tree.subjects.find((s) => s.id === subjectId);
  if (!subject) {
    return wrap(
      <div className="flex flex-col items-center gap-4 border-2 border-dashed border-muted bg-bg p-8 text-center">
        <DashedCube /><h1 className="text-h2">{t("les.subjectNotFound")}</h1><ButtonLink href="/lessons/">{t("les.allSubjects")}</ButtonLink>
      </div>,
    );
  }
  const lists = playlistsFor(tree, subject.id);
  const topicName = (id: string | null) => { const tp = tree.topics.find((x) => x.id === id); return tp ? (locale === "ar" ? tp.name_ar : tp.name_en) : ""; };

  return wrap(
    <>
      <Link href="/lessons/" className="inline-flex min-h-11 items-center text-link underline underline-offset-4">{t("les.allSubjects")}</Link>
      <h1 className="border-b-2 border-fg pb-3 text-h2 md:text-h1">{locale === "ar" ? subject.name_ar : subject.name_en}</h1>
      {lists.length === 0 && <Notice dashed>{t("les.empty")}</Notice>}
      {lists.map((p) => {
        const n = p.lessons.filter((l) => done.has(l.id)).length;
        const label = t("les.progress", { n, total: p.lessons.length });
        const firstOpen = p.lessons.find((l) => !done.has(l.id)) ?? p.lessons[0];
        const showTopics = new Set(p.lessons.map((l) => l.topic_id)).size > 1;
        return (
          <section key={p.key} className="space-y-4 border-2 border-fg bg-bg p-4 md:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                {p.teacher?.photo_url
                  ? <img src={p.teacher.photo_url} alt="" className="h-14 w-14 border-2 border-fg object-cover" />
                  : <span aria-hidden="true" className="inline-flex h-14 w-14 items-center justify-center border-2 border-fg bg-orange text-h3 font-bold text-ink">{(p.teacher?.name ?? t("les.noTeacher")).charAt(0)}</span>}
                <div>
                  <h2 className="text-h3">{p.teacher?.name ?? t("les.noTeacher")}</h2>
                  {p.teacher?.university && <p className="text-small text-muted">{p.teacher.university}</p>}
                </div>
              </div>
              <ButtonLink href={`/lessons/view/?l=${firstOpen.id}`}>{n > 0 && n < p.lessons.length ? t("les.continue") : t("les.start")}</ButtonLink>
            </div>
            <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={p.lessons.length} aria-valuenow={n} className="flex gap-1">
              {p.lessons.map((l) => <span key={l.id} className={`h-2 flex-1 ${done.has(l.id) ? "bg-fg" : "bg-faint"}`} />)}
            </div>
            <p className="text-small text-muted">{label}</p>
            <ol>
              {p.lessons.map((l, i) => {
                const heading = showTopics && (i === 0 || p.lessons[i - 1].topic_id !== l.topic_id) ? topicName(l.topic_id) : null;
                return (
                  <li key={l.id}>
                    {heading && <h3 className="mt-3 border-b border-line pb-1 font-semibold">{heading}</h3>}
                    <Link href={`/lessons/view/?l=${l.id}`} className="flex min-h-11 items-center gap-3 border-s-4 border-transparent px-3 py-1 hover:border-orange hover:bg-faint">
                      <span className="w-7 shrink-0 text-center font-bold text-muted">{i + 1}</span>
                      <span className="flex-1">{locale === "ar" && l.title_ar ? l.title_ar : l.title_en}</span>
                      {done.has(l.id) && <Chip variant="solid">{t("les.done")}</Chip>}
                    </Link>
                  </li>
                );
              })}
            </ol>
          </section>
        );
      })}
    </>,
  );
}
