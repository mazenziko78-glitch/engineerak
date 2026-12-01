"use client";
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useI18n } from "@/i18n";
import { useAuth } from "@/lib/auth";
import { getLessonTree, playlistsFor, type LessonTree } from "@/lib/lessons";
import { Button } from "../ui/Button";
import { Chip } from "../ui/Chip";
import { Notice } from "../ui/Field";
import { useDone } from "./useDone";

/** Lessons home: one card per subject (Math 1, Physics, Engineering Drawing...). Open a subject to pick a teacher's playlist. */
export function LessonsView() {
  const { t, locale } = useI18n();
  const { user, configured } = useAuth();
  const done = useDone();
  const [tree, setTree] = useState<LessonTree | null>(null);
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");
  const [tries, setTries] = useState(0);

  useEffect(() => {
    if (!configured) return;
    setStatus("loading");
    getLessonTree().then((x) => { setTree(x); setStatus("ok"); }).catch(() => setStatus("error"));
  }, [configured, tries]);

  const wrap = (c: ReactNode) => <div className="mx-auto max-w-page space-y-6 px-4 py-8"><h1 className="border-b-2 border-fg pb-3 text-h2 md:text-h1">{t("nav.lessons")}</h1>{c}</div>;
  if (!configured) return wrap(<Notice dashed>{t("auth.error.notConfigured")}</Notice>);
  if (status === "loading") return wrap(<Notice dashed>{t("auth.loading")}</Notice>);
  if (status === "error" || !tree) return wrap(<div className="space-y-3"><Notice>{t("lib.error")}</Notice><Button onClick={() => setTries((n) => n + 1)}>{t("lib.retry")}</Button></div>);

  const cards = tree.subjects
    .map((s) => ({ s, lists: playlistsFor(tree, s.id) }))
    .filter((x) => x.lists.length);
  if (!cards.length) return wrap(<Notice dashed>{t("les.empty")}</Notice>);

  return wrap(
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {cards.map(({ s, lists }) => {
        const all = lists.flatMap((p) => p.lessons);
        const n = all.filter((l) => done.has(l.id)).length;
        const teachers = lists.filter((p) => p.teacher).length;
        const label = t("les.progress", { n, total: all.length });
        return (
          <li key={s.id}>
            <Link href={`/lessons/subject/?s=${s.id}`} className="flex h-full flex-col gap-3 border-2 border-fg bg-bg p-4 hover:border-orange">
              <h2 className="text-h2">{locale === "ar" ? s.name_ar : s.name_en}</h2>
              <div className="flex flex-wrap gap-2">
                {teachers > 0 && <Chip>{t("les.teachersCount", { n: teachers })}</Chip>}
                <Chip>{t("les.lessonsCount", { n: all.length })}</Chip>
              </div>
              {user && (
                <div className="mt-auto space-y-1">
                  <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={all.length} aria-valuenow={n} className="flex gap-1">
                    {all.map((l) => <span key={l.id} className={`h-2 flex-1 ${done.has(l.id) ? "bg-fg" : "bg-faint"}`} />)}
                  </div>
                  <p className="text-small text-muted">{label}</p>
                </div>
              )}
            </Link>
          </li>
        );
      })}
    </ul>,
  );
}
