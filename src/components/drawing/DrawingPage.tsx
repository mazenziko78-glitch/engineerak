"use client";
import { type ReactNode, useEffect, useState } from "react";
import Link from "next/link";
import { useI18n } from "@/i18n";
import { useAuth } from "@/lib/auth";
import type { Drawing, DrawingIssue } from "@/lib/drawing/schema";
import { countView, diffKey, getDrawing, typeKey, type DrawingRow } from "@/lib/drawings";
import { isYouTubeId } from "@/lib/lessons";
import { getSupabase } from "@/lib/supabase";
import { Button, ButtonLink } from "../ui/Button";
import { Chip } from "../ui/Chip";
import { DashedCube } from "../ui/DashedCube";
import { Notice } from "../ui/Field";
import { LazyYouTube } from "../lessons/LazyYouTube";
import { StepViewer } from "./StepViewer";

type State =
  | { kind: "loading" } | { kind: "notfound" } | { kind: "error" }
  | { kind: "invalid"; errors: DrawingIssue[] }
  | { kind: "ok"; row: DrawingRow; drawing: Drawing; practiceSheetId: string | null; initialStep: number; resume: boolean };

/** /drawings/view/?d=<slug>&step=N : reads the URL, fetches from Supabase, shows the Step Viewer. */
export function DrawingPage() {
  const { t, locale } = useI18n();
  const { ready } = useAuth();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancel = false;
    const params = new URLSearchParams(window.location.search);
    const slug = params.get("d");
    const stepParam = parseInt(params.get("step") ?? "", 10);
    if (!slug) { setState({ kind: "notfound" }); return; }
    setState({ kind: "loading" });
    (async () => {
      try {
        const res = await getDrawing(slug);
        if (cancel) return;
        if (!res) return setState({ kind: "notfound" });
        if (!res.drawing) return setState({ kind: "invalid", errors: res.errors });
        countView(slug);
        // Is there a sheet question linked to this drawing? Then "Practice this" appears.
        const { data } = await getSupabase()!.from("questions").select("sheet_id").eq("linked_drawing_id", res.row.id).is("deleted_at", null).limit(1);
        if (cancel) return;
        setState({
          kind: "ok", row: res.row, drawing: res.drawing,
          practiceSheetId: (data?.[0] as { sheet_id: string } | undefined)?.sheet_id ?? null,
          initialStep: Number.isFinite(stepParam) ? stepParam : 1,
          resume: !Number.isFinite(stepParam),
        });
      } catch { if (!cancel) setState({ kind: "error" }); }
    })();
    return () => { cancel = true; };
  }, [attempt]);

  const wrap = (children: ReactNode) => <div className="mx-auto max-w-page space-y-4 px-4 py-10">{children}</div>;
  // Wait for the sign-in check so a signed-in student never sees the guest limit flash by.
  if (!ready || state.kind === "loading") return wrap(<Notice dashed>{t("auth.loading")}</Notice>);
  if (state.kind === "notfound") {
    return wrap(
      <div className="flex flex-col items-center gap-4 border-2 border-dashed border-muted bg-bg p-8 text-center">
        <DashedCube /><h1 className="text-h2">{t("view.notFound")}</h1>
        <ButtonLink href="/drawings/">{t("view.back")}</ButtonLink>
      </div>,
    );
  }
  if (state.kind === "error") return wrap(<><Notice>{t("lib.error")}</Notice><Button onClick={() => setAttempt((a) => a + 1)}>{t("lib.retry")}</Button></>);
  if (state.kind === "invalid") {
    return wrap(
      <>
        <Notice>{t("view.invalid")}</Notice>
        <ul className="space-y-1 text-small" dir="ltr">
          {state.errors.slice(0, 8).map((e, i) => <li key={i}><code className="font-mono">{e.path}</code>: {e.message}</li>)}
        </ul>
      </>,
    );
  }

  const { row, drawing } = state;
  const title = locale === "ar" && row.title_ar ? row.title_ar : row.title_en;
  const yt = drawing.meta.youtube_id ?? null;
  return (
    <>
      <div className="mx-auto max-w-page space-y-3 px-4 pb-4 pt-6">
        <Link href="/drawings/" className="inline-flex min-h-11 items-center text-link underline underline-offset-4">{t("view.back")}</Link>
        <h1 className="text-h2 md:text-h1">{title}</h1>
        <div className="flex flex-wrap gap-2">
          <Chip>{typeKey[row.type] ? t(typeKey[row.type]) : row.type}</Chip>
          <Chip>{diffKey[row.difficulty] ? t(diffKey[row.difficulty]) : row.difficulty}</Chip>
          {row.sheet_code && <Chip variant="solid">{row.sheet_code}</Chip>}
        </div>
      </div>
      <StepViewer key={row.slug} drawing={drawing} initialStep={state.initialStep} resume={state.resume}
        meta={{ id: row.id, slug: row.slug, practiceSheetId: state.practiceSheetId, youtubeId: drawing.meta.youtube_id ?? null }} />
      {/* Optional explainer video (set meta.youtube_id in the drawing). Loads only when the student presses play. */}
      {isYouTubeId(yt) && (
        <section className="mx-auto max-w-page space-y-3 px-4 pb-8">
          <h2 className="border-b-2 border-fg pb-2 text-h3">{t("view.videoTitle")}</h2>
          <div className="max-w-3xl"><LazyYouTube id={yt} title={title} /></div>
        </section>
      )}
    </>
  );
}
