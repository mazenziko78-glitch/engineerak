"use client";
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useI18n } from "@/i18n";
import { useAuth } from "@/lib/auth";
import { getLesson, getLessonTree, getSheetsByIds, isYouTubeId, parseLinks, playlistsFor, subjectOfLesson, type LessonFull, type LessonLite, type Playlist } from "@/lib/lessons";
import type { SheetRow } from "@/lib/sheets";
import { getSupabase } from "@/lib/supabase";
import { Button, ButtonLink } from "../ui/Button";
import { Chip } from "../ui/Chip";
import { DashedCube } from "../ui/DashedCube";
import { Notice } from "../ui/Field";
import { LessonMarkdown } from "../ui/LessonMarkdown";
import { LazyYouTube } from "./LazyYouTube";
import { useDone } from "./useDone";

type Load =
  | { kind: "loading" } | { kind: "notfound" } | { kind: "error" }
  | { kind: "ok"; lesson: LessonFull; playlist: Playlist | null; subject: { id: string; name_en: string; name_ar: string } | null; sheets: SheetRow[] };

/** /lessons/view/?l=<id> : the video, notes, links and related drawings/sheets, plus the teacher's playlist beside it. */
export function LessonPage() {
  const { t, locale } = useI18n();
  const { user, ready } = useAuth();
  const doneSet = useDone();
  const [load, setLoad] = useState<Load>({ kind: "loading" });
  const [tries, setTries] = useState(0);
  const [done, setDone] = useState(false);

  useEffect(() => {
    let cancel = false;
    const id = new URLSearchParams(window.location.search).get("l");
    if (!id) { setLoad({ kind: "notfound" }); return; }
    setLoad({ kind: "loading" });
    (async () => {
      try {
        const lesson = await getLesson(id);
        if (cancel) return;
        if (!lesson) return setLoad({ kind: "notfound" });
        const tree = await getLessonTree();
        const subject = subjectOfLesson(tree, lesson);
        const playlist = subject ? playlistsFor(tree, subject.id).find((p) => p.lessons.some((l) => l.id === lesson.id)) ?? null : null;
        const sheets = await getSheetsByIds(lesson.related_sheet_ids ?? []);
        if (cancel) return;
        setLoad({ kind: "ok", lesson, playlist, subject, sheets });
      } catch { if (!cancel) setLoad({ kind: "error" }); }
    })();
    return () => { cancel = true; };
  }, [tries]);

  const lessonId = load.kind === "ok" ? load.lesson.id : null;
  useEffect(() => { setDone(lessonId ? doneSet.has(lessonId) : false); }, [doneSet, lessonId]);

  async function toggleDone() {
    const sb = getSupabase();
    if (!sb || !user || !lessonId) return;
    const key = { user_id: user.id, item_type: "lesson", item_id: lessonId };
    if (done) await sb.from("progress").delete().match(key);
    else await sb.from("progress").upsert({ ...key, last_step: 0, status: "completed" }, { onConflict: "user_id,item_type,item_id" });
    setDone(!done);
  }

  const wrap = (c: ReactNode) => <div className="mx-auto max-w-5xl space-y-6 px-4 py-8">{c}</div>;
  if (!ready || load.kind === "loading") return wrap(<Notice dashed>{t("auth.loading")}</Notice>);
  if (load.kind === "notfound") {
    return wrap(
      <div className="flex flex-col items-center gap-4 border-2 border-dashed border-muted bg-bg p-8 text-center">
        <DashedCube /><h1 className="text-h2">{t("les.notFound")}</h1><ButtonLink href="/lessons/">{t("les.allSubjects")}</ButtonLink>
      </div>,
    );
  }
  if (load.kind === "error") return wrap(<><Notice>{t("lib.error")}</Notice><Button onClick={() => setTries((n) => n + 1)}>{t("lib.retry")}</Button></>);

  const { lesson, playlist, subject, sheets } = load;
  const pick = (en?: string | null, ar?: string | null) => (locale === "ar" && ar ? ar : en ?? "");
  const title = pick(lesson.title_en, lesson.title_ar);
  const body = pick(lesson.body_en, lesson.body_ar);
  const links = parseLinks(lesson.links);
  const list = playlist?.lessons ?? [];
  const at = list.findIndex((l) => l.id === lesson.id);
  const prev: LessonLite | null = at > 0 ? list[at - 1] : null;
  const next: LessonLite | null = at >= 0 && at < list.length - 1 ? list[at + 1] : null;
  const subjectName = subject ? (locale === "ar" ? subject.name_ar : subject.name_en) : "";
  const h2 = "border-b-2 border-fg pb-2 text-h3";

  return wrap(
    <>
      <Link href={subject ? `/lessons/subject/?s=${subject.id}` : "/lessons/"} className="inline-flex min-h-11 items-center text-link underline underline-offset-4">
        {subject ? t("les.backSubject", { name: subjectName }) : t("les.allSubjects")}
      </Link>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0 space-y-6">
          <header className="space-y-3">
            {subjectName && <Chip>{subjectName}</Chip>}
            <h1 className="text-h2 md:text-h1">{title}</h1>
            {lesson.teacher && (
              <Link href="/teachers/" className="flex items-center gap-3">
                {lesson.teacher.photo_url
                  ? <img src={lesson.teacher.photo_url} alt="" className="h-12 w-12 border-2 border-fg object-cover" />
                  : <span aria-hidden="true" className="inline-flex h-12 w-12 items-center justify-center border-2 border-fg bg-orange font-bold text-ink">{lesson.teacher.name.charAt(0)}</span>}
                <span><span className="block font-semibold">{t("les.by", { name: lesson.teacher.name })}</span>
                  {lesson.teacher.university && <span className="block text-small text-muted">{lesson.teacher.university}</span>}</span>
              </Link>
            )}
          </header>

          {isYouTubeId(lesson.youtube_id) && <LazyYouTube id={lesson.youtube_id} title={title} />}
          {sheets.length > 0 && (
            <section className="space-y-2"><h2 className={h2}>{t("les.relatedSheets")}</h2>
              <ul className="space-y-2">{sheets.map((s) => (
                <li key={s.id}>
                  <Link href={`/sheets/view/?s=${s.id}`} className="flex min-h-11 items-center justify-between gap-3 border-2 border-fg bg-bg px-4 py-2 hover:border-orange">
                    <span className="font-semibold">{pick(s.title_en, s.title_ar)}</span>
                    <Chip variant="solid">{t(s.mode === "assignment" ? "sheet.mode.assignment" : "sheet.mode.practice")}</Chip>
                  </Link>
                </li>
              ))}</ul>
            </section>
          )}
          {body && <LessonMarkdown text={body} />}
          {links.length > 0 && (
            <section className="space-y-2"><h2 className={h2}>{t("les.links")}</h2>
              <ul className="space-y-1">{links.map((l, i) => (
                <li key={i}><a href={l.url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-link underline underline-offset-4">{pick(l.title_en, l.title_ar) || l.url}</a></li>
              ))}</ul>
            </section>
          )}
          <div className="flex flex-wrap items-center gap-3 border-t-2 border-fg pt-4">
            {user
              ? <Button variant={done ? "secondary" : "primary"} aria-pressed={done} onClick={toggleDone}>{done ? t("les.markUndone") : t("les.markDone")}</Button>
              : <Link href="/signin/" className="inline-flex min-h-11 items-center text-link underline underline-offset-4">{t("view.signinToSave")}</Link>}
            {done && <Chip variant="solid">{t("les.done")}</Chip>}
          </div>
          <nav className="flex flex-wrap justify-between gap-3">
            {prev ? <ButtonLink href={`/lessons/view/?l=${prev.id}`} variant="secondary">{t("les.prev")}</ButtonLink> : <span />}
            {next && <ButtonLink href={`/lessons/view/?l=${next.id}`}>{t("les.next")}</ButtonLink>}
          </nav>
        </div>

        {/* The teacher's playlist: current video marked with the thick orange line */}
        {list.length > 1 && (
          <aside aria-label={t("les.upNext")} className="space-y-2 border-2 border-fg bg-bg p-3 lg:sticky lg:top-20 lg:self-start">
            <h2 className="border-b-2 border-fg pb-2 font-bold">{t("les.upNext")}</h2>
            <ol className="max-h-[60vh] overflow-y-auto">
              {list.map((l, i) => (
                <li key={l.id}>
                  <Link href={`/lessons/view/?l=${l.id}`} aria-current={l.id === lesson.id ? "page" : undefined}
                    className={`flex min-h-11 items-center gap-2 border-s-4 px-2 py-1 hover:bg-faint ${l.id === lesson.id ? "border-orange font-bold" : "border-transparent"}`}>
                    <span className="w-6 shrink-0 text-center text-muted">{i + 1}</span>
                    <span className="flex-1">{pick(l.title_en, l.title_ar)}</span>
                    {doneSet.has(l.id) && <Chip variant="solid">{t("les.done")}</Chip>}
                  </Link>
                </li>
              ))}
            </ol>
          </aside>
        )}
      </div>
    </>,
  );
}
