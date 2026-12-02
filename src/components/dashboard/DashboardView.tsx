"use client";
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useI18n, type MessageKey } from "@/i18n";
import { useAuth } from "@/lib/auth";
import { getLessonTree, playlistsFor, type LessonTree } from "@/lib/lessons";
import { getSupabase } from "@/lib/supabase";
import { RequireAuth } from "../auth/RequireAuth";
import { Button, ButtonLink } from "../ui/Button";
import { Chip } from "../ui/Chip";
import { Notice } from "../ui/Field";

interface Prog { item_type: "drawing" | "lesson" | "sheet"; item_id: string; last_step: number; status: string; score: number | null; updated_at: string }
interface Draw { id: string; slug: string; title_en: string; title_ar: string | null; step_count: number; subject_id: string | null }
interface SheetT { id: string; title_en: string; title_ar: string | null }
interface Req { id: string; status: string; reference: string | null; subject: string | null }
interface Data { prog: Prog[]; bookmarks: { item_type: Prog["item_type"]; item_id: string }[]; reqs: Req[]; attemptSheets: string[]; drawings: Draw[]; sheets: SheetT[]; tree: LessonTree; openReqs: number }

function Dash() {
  const { t, locale } = useI18n();
  const { user, profile } = useAuth();
  const [d, setD] = useState<Data | null>(null);
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");
  const [tries, setTries] = useState(0);

  useEffect(() => {
    const sb = getSupabase();
    if (!sb || !user) return;
    let cancel = false;
    setStatus("loading");
    void (async () => {
      try {
        // Every query is limited to this student's own rows by Row Level Security.
        const [pr, bm, rq, at, open, tree] = await Promise.all([
          sb.from("progress").select("item_type,item_id,last_step,status,score,updated_at").eq("user_id", user.id).order("updated_at", { ascending: false }).limit(300),
          sb.from("bookmarks").select("item_type,item_id").eq("user_id", user.id).order("created_at", { ascending: false }).limit(50),
          sb.from("drawing_requests").select("id,status,reference,subject").order("created_at", { ascending: false }).limit(3),
          sb.from("attempts").select("sheet_id").eq("user_id", user.id).order("created_at", { ascending: false }).limit(100),
          sb.from("drawing_requests").select("id", { count: "exact", head: true }).in("status", ["received", "in_progress"]),
          getLessonTree(),
        ]);
        const prog = (pr.data ?? []) as Prog[];
        const bookmarks = (bm.data ?? []) as Data["bookmarks"];
        const attemptSheets = [...new Set(((at.data ?? []) as { sheet_id: string }[]).map((r) => r.sheet_id))];
        const ids = (type: Prog["item_type"]) => [...new Set([...prog, ...bookmarks].filter((r) => r.item_type === type).map((r) => r.item_id))];
        const sheetIds = [...new Set([...ids("sheet"), ...attemptSheets])];
        const [dr, sh] = await Promise.all([
          ids("drawing").length ? sb.from("drawings").select("id,slug,title_en,title_ar,step_count,subject_id").in("id", ids("drawing")) : Promise.resolve({ data: [] }),
          sheetIds.length ? sb.from("sheets").select("id,title_en,title_ar").in("id", sheetIds) : Promise.resolve({ data: [] }),
        ]);
        if (cancel) return;
        setD({ prog, bookmarks, reqs: (rq.data ?? []) as Req[], attemptSheets, drawings: (dr.data ?? []) as Draw[], sheets: (sh.data ?? []) as SheetT[], tree, openReqs: open.count ?? 0 });
        setStatus("ok");
      } catch { if (!cancel) setStatus("error"); }
    })();
    return () => { cancel = true; };
  }, [user, tries]);

  const wrap = (c: ReactNode) => (
    <div className="mx-auto max-w-page space-y-6 px-4 py-8">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-fg pb-3">
        <h1 className="text-h2 md:text-h1">{t("dash.title")}</h1>
        <ButtonLink href="/profile/" variant="secondary">{t("dash.editProfile")}</ButtonLink>
      </div>
      {c}
    </div>
  );
  if (status === "loading") return wrap(<Notice dashed>{t("auth.loading")}</Notice>);
  if (status === "error" || !d) return wrap(<div className="space-y-3"><Notice>{t("lib.error")}</Notice><Button onClick={() => setTries((n) => n + 1)}>{t("lib.retry")}</Button></div>);

  const pick = (en: string, ar: string | null) => (locale === "ar" && ar ? ar : en);
  const drawing = (id: string) => d.drawings.find((x) => x.id === id);
  const sheet = (id: string) => d.sheets.find((x) => x.id === id);
  const lessonById = (id: string) => d.tree.lessons.find((l) => l.id === id);
  const doneLessons = new Set(d.prog.filter((p) => p.item_type === "lesson" && p.status === "completed").map((p) => p.item_id));
  const doneDrawings = d.prog.filter((p) => p.item_type === "drawing" && p.status === "completed");
  const doneSheets = new Set(d.prog.filter((p) => p.item_type === "sheet" && p.status === "completed").map((p) => p.item_id));

  // ----- Continue where you left off -----
  const cards: { key: string; type: MessageKey; text: string; href: string }[] = [];
  const dp = d.prog.find((p) => p.item_type === "drawing" && p.status === "in_progress" && drawing(p.item_id));
  if (dp) {
    const dr = drawing(dp.item_id)!;
    cards.push({ key: "d", type: "dash.type.drawing", text: t("dash.drawingAt", { title: pick(dr.title_en, dr.title_ar), n: dp.last_step, total: dr.step_count }), href: `/drawings/view/?d=${encodeURIComponent(dr.slug)}&step=${dp.last_step}` });
  }
  const lastLesson = d.prog.find((p) => p.item_type === "lesson" && p.status === "completed");
  if (lastLesson) {
    const l = lessonById(lastLesson.item_id);
    const topic = l && d.tree.topics.find((x) => x.id === l.topic_id);
    const list = topic ? playlistsFor(d.tree, topic.subject_id).find((p) => p.lessons.some((x) => x.id === l!.id))?.lessons ?? [] : [];
    const next = list.slice(list.findIndex((x) => x.id === l!.id) + 1).find((x) => !doneLessons.has(x.id));
    if (next) cards.push({ key: "l", type: "dash.type.lesson", text: t("dash.lessonNext", { title: pick(next.title_en, next.title_ar) }), href: `/lessons/view/?l=${next.id}` });
  }
  const unfinished = d.attemptSheets.find((id) => !doneSheets.has(id) && sheet(id));
  if (unfinished) { const s = sheet(unfinished)!; cards.push({ key: "s", type: "dash.type.sheet", text: t("dash.sheetOpen", { title: pick(s.title_en, s.title_ar) }), href: `/sheets/view/?s=${s.id}` }); }

  // ----- Progress per subject -----
  const subjects = d.tree.subjects.map((s) => {
    const lessons = d.tree.lessons.filter((l) => d.tree.topics.some((tp) => tp.id === l.topic_id && tp.subject_id === s.id));
    const done = lessons.filter((l) => doneLessons.has(l.id)).length;
    const drawings = doneDrawings.filter((p) => drawing(p.item_id)?.subject_id === s.id).length;
    return { s, lessons: lessons.length, done, drawings };
  }).filter((x) => x.lessons > 0 || x.drawings > 0);

  const box = "space-y-3 border-2 border-fg bg-bg p-4";
  const h = "border-b-2 border-fg pb-2 text-h3";
  const none = <p className="text-muted">{t("dash.none")}</p>;
  const bookmarkRows = d.bookmarks.map((b) => {
    if (b.item_type === "drawing") { const x = drawing(b.item_id); return x && { key: b.item_id, type: b.item_type, title: pick(x.title_en, x.title_ar), href: `/drawings/view/?d=${encodeURIComponent(x.slug)}` }; }
    if (b.item_type === "lesson") { const x = lessonById(b.item_id); return x && { key: b.item_id, type: b.item_type, title: pick(x.title_en, x.title_ar), href: `/lessons/view/?l=${x.id}` }; }
    const x = sheet(b.item_id); return x && { key: b.item_id, type: b.item_type, title: pick(x.title_en, x.title_ar), href: `/sheets/view/?s=${x.id}` };
  }).filter(Boolean) as { key: string; type: Prog["item_type"]; title: string; href: string }[];

  return wrap(
    <>
      {profile && (!profile.university || !profile.academic_year) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-2 border-dashed border-muted p-4">
          <p className="font-semibold">{t("dash.completeProfile")}</p>
          <ButtonLink href="/profile/" variant="secondary">{t("dash.editProfile")}</ButtonLink>
        </div>
      )}
      <section className={box} aria-labelledby="dc"><h2 id="dc" className={h}>{t("dash.continue")}</h2>
        {cards.length === 0 ? (
          <div className="flex flex-wrap items-center gap-3"><p className="text-muted">{t("dash.startHere")}</p><ButtonLink href="/drawings/">{t("nav.drawings")}</ButtonLink></div>
        ) : (
          <ul className="grid gap-3 md:grid-cols-3">
            {cards.map((c) => (
              <li key={c.key}><Link href={c.href} className="flex h-full flex-col gap-2 border-4 border-orange bg-bg p-4 hover:bg-faint"><Chip className="self-start">{t(c.type)}</Chip><span className="font-semibold">{c.text}</span></Link></li>
            ))}
          </ul>
        )}
      </section>

      <div className="grid gap-4 lg:grid-cols-2">
        <section className={box} aria-labelledby="ds"><h2 id="ds" className={h}>{t("dash.bySubject")}</h2>
          {subjects.length === 0 ? none : subjects.map(({ s, lessons, done, drawings }) => (
            <div key={s.id} className="space-y-1">
              <p className="font-semibold">{locale === "ar" ? s.name_ar : s.name_en}</p>
              {lessons > 0 && (
                <>
                  <div role="progressbar" aria-label={t("les.progress", { n: done, total: lessons })} aria-valuemin={0} aria-valuemax={lessons} aria-valuenow={done} className="flex gap-1">
                    {Array.from({ length: lessons }, (_, i) => <span key={i} className={`h-2 flex-1 ${i < done ? "bg-fg" : "bg-faint"}`} />)}
                  </div>
                  <p className="text-small text-muted">{t("les.progress", { n: done, total: lessons })}</p>
                </>
              )}
              {drawings > 0 && <p className="text-small text-muted">{t("dash.drawingsDone", { n: drawings })}</p>}
            </div>
          ))}
        </section>

        <section className={box} aria-labelledby="dd"><h2 id="dd" className={h}>{t("dash.completedDrawings")}</h2>
          {doneDrawings.filter((p) => drawing(p.item_id)).length === 0 ? none : (
            <ul>{doneDrawings.map((p) => { const x = drawing(p.item_id); return x && (
              <li key={p.item_id}><Link href={`/drawings/view/?d=${encodeURIComponent(x.slug)}`} className="inline-flex min-h-11 items-center text-link underline underline-offset-4">{pick(x.title_en, x.title_ar)}</Link></li>
            ); })}</ul>
          )}
        </section>

        <section className={box} aria-labelledby="dsc"><h2 id="dsc" className={h}>{t("dash.sheetScores")}</h2>
          {d.prog.filter((p) => p.item_type === "sheet" && p.score != null && sheet(p.item_id)).length === 0 ? none : (
            <ul>{d.prog.filter((p) => p.item_type === "sheet" && p.score != null).map((p) => { const x = sheet(p.item_id); return x && (
              <li key={p.item_id} className="flex items-center justify-between gap-3">
                <Link href={`/sheets/view/?s=${x.id}`} className="inline-flex min-h-11 items-center text-link underline underline-offset-4">{pick(x.title_en, x.title_ar)}</Link>
                <Chip variant="solid">{t("sheet.score", { n: Math.round(p.score!) })}</Chip>
              </li>
            ); })}</ul>
          )}
        </section>

        <section className={box} aria-labelledby="db"><h2 id="db" className={h}>{t("dash.bookmarks")}</h2>
          {bookmarkRows.length === 0 ? none : (
            <ul>{bookmarkRows.map((b) => (
              <li key={`${b.type}-${b.key}`} className="flex items-center gap-2"><Chip>{t(`dash.type.${b.type}` as MessageKey)}</Chip>
                <Link href={b.href} className="inline-flex min-h-11 items-center text-link underline underline-offset-4">{b.title}</Link></li>
            ))}</ul>
          )}
        </section>
      </div>

      <section className={box} aria-labelledby="dr">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-fg pb-2">
          <h2 id="dr" className="text-h3">{t("req.mine")}</h2>
          <div className="flex items-center gap-2">{d.openReqs > 0 && <Chip variant="solid">{t("dash.openReq", { n: d.openReqs })}</Chip>}<ButtonLink href="/request/mine/" variant="secondary">{t("req.mine")}</ButtonLink></div>
        </div>
        {d.reqs.length === 0 ? none : (
          <ul className="space-y-1">{d.reqs.map((r) => (
            <li key={r.id} className="flex items-center gap-2"><Chip variant={r.status === "published" ? "solid" : "outline"}>{t(`req.status.${r.status}` as MessageKey)}</Chip><span dir="auto">{[r.reference, r.subject].filter(Boolean).join(" · ") || "—"}</span></li>
          ))}</ul>
        )}
      </section>
    </>,
  );
}

export function DashboardView() {
  return <RequireAuth><Dash /></RequireAuth>;
}
