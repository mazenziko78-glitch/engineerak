"use client";
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent, type ReactNode } from "react";
import Link from "next/link";
import { useI18n } from "@/i18n";
import { useAuth } from "@/lib/auth";
import { GUEST_LIMITS } from "@/lib/access";
import { fitBox } from "@/lib/drawing/geometry";
import type { Drawing } from "@/lib/drawing/schema";
import { getSupabase } from "@/lib/supabase";
import { setPageContext, type TutorContext } from "@/lib/tutor";
import { SignupPrompt } from "../auth/SignupPrompt";
import { ExplainStepButton } from "../tutor/TutorButtons";
import { Button, ButtonLink } from "../ui/Button";
import { Chip } from "../ui/Chip";
import { Notice, TextAreaField } from "../ui/Field";
import { Markdown } from "../ui/Markdown";
import { DrawingSvg } from "./DrawingSvg";

export interface ViewerMeta { id: string; slug: string; practiceSheetId?: string | null; youtubeId?: string | null }
interface Props {
  /** Show the "Explain this step" AI button. Default: on for the full viewer, off for compact previews (home demo, admin). */
  tutor?: boolean;
  drawing: Drawing;
  /** Database identity. Without it (home sample) nothing is saved and the action buttons are hidden. */
  meta?: ViewerMeta | null;
  initialStep?: number;
  /** Jump back to the saved step when the link has no ?step= */
  resume?: boolean;
  /** Apply the "first 2 steps" guest limit */
  limitGuests?: boolean;
  /** Smaller version for the home page */
  compact?: boolean;
}
type Speed = "slow" | "normal" | "fast";
const SPEED_MS: Record<Speed, number> = { slow: 3500, normal: 2200, fast: 1200 };
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));

function Toggle({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick}
      className={`inline-flex min-h-11 items-center border-2 border-fg px-3 font-semibold ${on ? "bg-fg text-bg" : "bg-bg text-fg hover:bg-faint"}`}>
      {children}
    </button>
  );
}
const label = "text-small font-semibold uppercase tracking-[0.12em] rtl:tracking-normal";

export function StepViewer({ drawing, meta = null, initialStep = 1, resume = false, limitGuests = true, compact = false, tutor = !compact }: Props) {
  const { t, locale } = useI18n();
  const { user, ready } = useAuth();
  const steps = useMemo(() => [...drawing.steps].sort((a, b) => a.n - b.n), [drawing]);
  const total = steps.length;
  const signedIn = !!user || !limitGuests;
  const maxStep = signedIn ? total : Math.min(total, GUEST_LIMITS.freeSteps);

  const [step, setStep] = useState(clamp(initialStep, 1, total));
  const [full, setFull] = useState(false);
  const [compare, setCompare] = useState(false);
  const [side, setSide] = useState<"now" | "final">("now");
  const [construction, setConstruction] = useState(true);
  const [dimensions, setDimensions] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState<Speed>("normal");
  const [notice, setNotice] = useState<string | null>(null);

  const box = useMemo(() => fitBox(drawing), [drawing]);
  const [view, setView] = useState({ cx: box.x + box.w / 2, cy: box.y + box.h / 2, z: 1 });
  const viewRef = useRef(view);
  viewRef.current = view;
  const stepRef = useRef(step);
  stepRef.current = step;
  const canvasRef = useRef<HTMLDivElement>(null);

  const locked = step > maxStep; // guests past the free steps
  const shownStep = Math.min(step, maxStep);
  const current = steps[shownStep - 1];
  const pick = (en: string | undefined, ar: string | undefined) => (locale === "ar" && ar ? ar : en);
  const title = pick(current.title_en, current.title_ar) ?? "";
  const text = pick(current.text_en, current.text_ar);
  const tip = pick(current.tip_en, current.tip_ar);
  const mistake = pick(current.mistake_en, current.mistake_ar);
  const videoHref = meta?.youtubeId && current.video_t != null ? `https://www.youtube.com/watch?v=${meta.youtubeId}&t=${current.video_t}s` : null;
  const drawingTitle = pick(drawing.meta.title_en, drawing.meta.title_ar) ?? "";

  // AI tutor context: the step on screen (only content that is already visible to this student).
  const tutorContext: TutorContext = { pageType: "drawing", title: drawingTitle, step: { n: shownStep, title }, stepText: text, stepTip: tip, stepMistake: mistake };
  useEffect(() => {
    if (meta && tutor && !locked) setPageContext(tutorContext);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meta, tutor, locked, shownStep, locale, title, drawingTitle]);
  useEffect(() => () => { if (meta) setPageContext({}); }, [meta]);

  // ---------- navigation ----------
  const goTo = useCallback((n: number) => { setFull(false); setStep(clamp(n, 1, total)); }, [total]);
  const toggleFull = useCallback(() => {
    if (maxStep < total) { setStep(maxStep + 1); setFull(false); return; } // guests: show the sign-up prompt instead
    setFull((f) => !f); setPlaying(false);
  }, [maxStep, total]);

  // Keyboard: left/right, Home/End, F
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "ArrowLeft") goTo(stepRef.current - 1);
      else if (e.key === "ArrowRight") goTo(stepRef.current + 1);
      else if (e.key === "Home") goTo(1);
      else if (e.key === "End") goTo(total);
      else if (e.key === "f" || e.key === "F") toggleFull();
      else return;
      e.preventDefault();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [goTo, toggleFull, total]);

  // Autoplay
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => {
      if (stepRef.current >= maxStep) setPlaying(false);
      else setStep(stepRef.current + 1);
    }, SPEED_MS[speed]);
    return () => clearInterval(id);
  }, [playing, speed, maxStep]);
  const togglePlay = () => {
    if (!playing && stepRef.current >= maxStep) setStep(1);
    setFull(false);
    setPlaying((p) => !p);
  };

  // ---------- zoom and pan ----------
  const fit = useCallback(() => setView({ cx: box.x + box.w / 2, cy: box.y + box.h / 2, z: 1 }), [box]);
  useEffect(() => fit(), [fit]);

  const zoomAt = useCallback((px: number, py: number, factor: number) => {
    const el = canvasRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    setView((v) => {
      const scale = Math.min(r.width / (box.w / v.z), r.height / (box.h / v.z)); // px per mm now
      const z = clamp(v.z * factor, 0.5, 40);
      const scale2 = Math.min(r.width / (box.w / z), r.height / (box.h / z));
      const sx = px - (r.left + r.width / 2), sy = py - (r.top + r.height / 2);
      const wx = v.cx + sx / scale, wy = v.cy + sy / scale; // the point under the cursor stays put
      return { z, cx: wx - sx / scale2, cy: wy - sy / scale2 };
    });
  }, [box]);
  const zoomCenter = (factor: number) => {
    const r = canvasRef.current?.getBoundingClientRect();
    if (r) zoomAt(r.left + r.width / 2, r.top + r.height / 2, factor);
  };

  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => { e.preventDefault(); zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.15 : 1 / 1.15); };
    el.addEventListener("wheel", onWheel, { passive: false }); // needs preventDefault, so not passive
    return () => el.removeEventListener("wheel", onWheel);
  }, [compare, zoomAt]);

  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const lastDist = useRef<number | null>(null);
  const onDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const onMove = (e: PointerEvent<HTMLDivElement>) => {
    const prev = pointers.current.get(e.pointerId);
    if (!prev) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const r = e.currentTarget.getBoundingClientRect();
    if (pointers.current.size === 1) {
      const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
      setView((v) => {
        const scale = Math.min(r.width / (box.w / v.z), r.height / (box.h / v.z));
        return { ...v, cx: v.cx - dx / scale, cy: v.cy - dy / scale };
      });
    } else if (pointers.current.size === 2) { // pinch
      const [a, b] = [...pointers.current.values()];
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (lastDist.current) zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, dist / lastDist.current);
      lastDist.current = dist;
    }
  };
  const onUp = (e: PointerEvent<HTMLDivElement>) => { pointers.current.delete(e.pointerId); lastDist.current = null; };

  const vw = box.w / view.z, vh = box.h / view.z;
  const viewBox = `${view.cx - vw / 2} ${view.cy - vh / 2} ${vw} ${vh}`;

  // ---------- saved progress, bookmark ----------
  const completedRef = useRef(false);
  const [progressReady, setProgressReady] = useState(false);
  const [resumed, setResumed] = useState(false);
  const [bookmarked, setBookmarked] = useState(false);

  useEffect(() => {
    if (!ready) return;
    const sb = getSupabase();
    if (!sb || !user || !meta) { setProgressReady(true); return; }
    let cancel = false;
    (async () => {
      const { data } = await sb.from("progress").select("last_step,status").eq("user_id", user.id).eq("item_type", "drawing").eq("item_id", meta.id).maybeSingle();
      if (cancel) return;
      if (data) {
        completedRef.current = data.status === "completed";
        if (resume && data.status !== "completed" && data.last_step > 1 && data.last_step <= total) { setStep(data.last_step); setResumed(true); }
      }
      const bm = await sb.from("bookmarks").select("item_id").eq("user_id", user.id).eq("item_type", "drawing").eq("item_id", meta.id).maybeSingle();
      if (!cancel) { setBookmarked(!!bm.data); setProgressReady(true); }
    })();
    return () => { cancel = true; };
  }, [ready, user, meta, resume, total]);

  useEffect(() => {
    const sb = getSupabase();
    if (!progressReady || !sb || !user || !meta) return;
    const id = setTimeout(() => {
      if (shownStep >= total) completedRef.current = true; // reaching the last step marks it complete
      void sb.from("progress").upsert(
        { user_id: user.id, item_type: "drawing", item_id: meta.id, last_step: shownStep, status: completedRef.current ? "completed" : "in_progress" },
        { onConflict: "user_id,item_type,item_id" },
      );
    }, 600);
    return () => clearTimeout(id);
  }, [shownStep, progressReady, user, meta, total]);

  // Keep ?d=slug&step=N in the address bar so the link can be shared at this step.
  useEffect(() => {
    if (!meta) return;
    const u = new URL(window.location.href);
    u.searchParams.set("d", meta.slug);
    u.searchParams.set("step", String(step));
    window.history.replaceState(null, "", u.toString());
  }, [step, meta]);

  async function toggleBookmark() {
    const sb = getSupabase();
    if (!sb || !user || !meta) return;
    const key = { user_id: user.id, item_type: "drawing", item_id: meta.id };
    if (bookmarked) await sb.from("bookmarks").delete().match(key);
    else await sb.from("bookmarks").insert(key);
    setBookmarked(!bookmarked);
  }
  async function share() {
    try { await navigator.clipboard.writeText(window.location.href); setNotice(t("view.copied")); }
    catch { setNotice(window.location.href); }
  }

  // ---------- report a mistake ----------
  const [reportOpen, setReportOpen] = useState(false);
  const [reportText, setReportText] = useState("");
  async function sendReport() {
    const sb = getSupabase();
    if (!sb || !user || !meta || !reportText.trim()) return;
    const { error } = await sb.from("reports").insert({ user_id: user.id, item_type: "drawing", item_id: meta.id, step_or_question: `step ${shownStep}`, message: reportText.trim() });
    setNotice(error ? t("auth.error.generic") : t("view.reportSent"));
    if (!error) { setReportText(""); setReportOpen(false); }
  }

  // ---------- render ----------
  const svgStep = full ? total : shownStep;
  const common = { drawing, showConstruction: construction, showDimensions: dimensions, locale } as const;
  const stepText = t("home.stepOf", { n: shownStep, total });

  return (
    <div className={compact ? "" : "mx-auto max-w-page px-4 pb-6"}>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <section aria-label={drawingTitle} className="space-y-3">
          <div className={`relative border-2 border-fg bg-bg ${compact ? "h-[40vh] min-h-[240px] md:h-[44vh]" : "h-[46vh] min-h-[260px] md:h-[58vh]"}`}>
            {compare ? (
              <div className="grid h-full md:grid-cols-2 md:divide-x-2 md:divide-fg">
                <figure className={`relative h-full ${side === "final" ? "hidden md:block" : ""}`}>
                  <DrawingSvg {...common} step={svgStep} mode={full ? "final" : "steps"} weight={1.4} className="h-full w-full" label={`${drawingTitle}: ${stepText}`} />
                  <figcaption className="absolute bottom-2 start-2"><Chip>{t("view.now")}</Chip></figcaption>
                </figure>
                <figure className={`relative h-full ${side === "now" ? "hidden md:block" : ""}`}>
                  <DrawingSvg {...common} step={total} mode="final" weight={1.4} className="h-full w-full" label={`${drawingTitle}: ${t("view.final")}`} />
                  <figcaption className="absolute bottom-2 start-2"><Chip variant="solid">{t("view.final")}</Chip></figcaption>
                </figure>
                <div className="absolute end-2 top-2 flex gap-1 md:hidden">
                  <Toggle on={side === "now"} onClick={() => setSide("now")}>{t("view.now")}</Toggle>
                  <Toggle on={side === "final"} onClick={() => setSide("final")}>{t("view.final")}</Toggle>
                </div>
              </div>
            ) : (
              <>
                <div ref={canvasRef} role="img" aria-label={`${t("view.canvasLabel")} ${drawingTitle}: ${stepText}`}
                  className="absolute inset-0 cursor-grab touch-none select-none active:cursor-grabbing"
                  onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
                  <DrawingSvg {...common} step={svgStep} mode={full ? "final" : "steps"} weight={1.4} animate viewBox={viewBox} className="h-full w-full" />
                </div>
                <div className="absolute end-2 top-2 z-10 flex flex-col gap-1">
                  {([["+", "view.zoomIn", () => zoomCenter(1.4)], ["−", "view.zoomOut", () => zoomCenter(1 / 1.4)]] as const).map(([sym, key, fn]) => (
                    <button key={key} type="button" aria-label={t(key)} onClick={fn} className="inline-flex h-11 w-11 items-center justify-center border-2 border-fg bg-bg text-h3 font-semibold hover:bg-fg hover:text-bg">{sym}</button>
                  ))}
                  <button type="button" onClick={fit} className="inline-flex h-11 min-w-11 items-center justify-center border-2 border-fg bg-bg px-2 text-small font-semibold hover:bg-fg hover:text-bg">{t("view.fit")}</button>
                </div>
              </>
            )}
          </div>

          {/* Progress segments: click any one to jump */}
          <div role="group" aria-label={stepText} className="flex gap-1">
            {steps.map((s, i) => {
              const n = i + 1;
              const tone = full || n < step ? "bg-fg" : n === step ? "bg-orange" : "bg-faint";
              return (
                <button key={s.n} type="button" onClick={() => goTo(n)} aria-current={n === step ? "step" : undefined}
                  aria-label={`${t("home.stepOf", { n, total })}: ${pick(s.title_en, s.title_ar) ?? ""}`} className="flex min-h-11 flex-1 items-center">
                  <span className={`h-2 w-full ${tone}`} />
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button variant="secondary" onClick={() => goTo(step - 1)} disabled={step <= 1}>{t("view.prev")}</Button>
            <Button onClick={() => goTo(step + 1)} disabled={step >= total}>{t("view.next")}</Button>
            <Button variant="secondary" onClick={togglePlay}>{playing ? t("view.pause") : t("view.play")}</Button>
            <select aria-label={t("view.speed")} value={speed} onChange={(e) => setSpeed(e.target.value as Speed)} className="min-h-11 border-2 border-fg bg-bg px-2">
              <option value="slow">{t("speed.slow")}</option>
              <option value="normal">{t("speed.normal")}</option>
              <option value="fast">{t("speed.fast")}</option>
            </select>
          </div>

          {!compact && (
            <div className="flex flex-wrap gap-2">
              <Toggle on={full} onClick={toggleFull}>{full ? t("view.backToSteps") : t("view.full")}</Toggle>
              <Toggle on={compare} onClick={() => setCompare((c) => !c)}>{t("view.compare")}</Toggle>
              <Toggle on={construction} onClick={() => setConstruction((c) => !c)}>{t("view.construction")}</Toggle>
              <Toggle on={dimensions} onClick={() => setDimensions((c) => !c)}>{t("view.dimensions")}</Toggle>
            </div>
          )}
          {!compact && <p className="hidden text-small text-muted md:block">{t("view.keys")}</p>}
        </section>

        {/* Explanation: beside the drawing on desktop, under it on phones */}
        <aside aria-live="polite" className="space-y-4 border-2 border-fg bg-bg p-4 lg:sticky lg:top-20 lg:self-start">
          {locked ? <SignupPrompt /> : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Chip>{stepText}</Chip>
                {resumed && <span className="text-small text-muted">{t("view.resumed")}</span>}
              </div>
              <h2 className="text-h3">{title}</h2>
              {text && <Markdown text={text} />}
              {tip && (
                <div className="border-s-4 border-orange ps-3">
                  <p className={label}>{t("view.tip")}</p>
                  <Markdown text={tip} />
                </div>
              )}
              {mistake && (
                <div className="border-2 border-dashed border-muted p-3">
                  <p className={label}>{t("view.mistake")}</p>
                  <Markdown text={mistake} />
                </div>
              )}
              {videoHref && <a href={videoHref} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-link underline underline-offset-4">{t("view.video")}</a>}
              {tutor && <div><ExplainStepButton context={tutorContext} /></div>}
            </>
          )}

          {!compact && meta && (
            <div className="space-y-3 border-t-2 border-fg pt-4">
              {!user && <p className="text-small text-muted">{t("view.signinToSave")}</p>}
              <div className="flex flex-wrap gap-2">
                {user && <Toggle on={bookmarked} onClick={toggleBookmark}>{bookmarked ? t("view.bookmarked") : t("view.bookmark")}</Toggle>}
                <Button variant="secondary" onClick={share}>{t("view.share")}</Button>
                {meta.practiceSheetId && <ButtonLink href={`/sheets/view/?s=${meta.practiceSheetId}`} variant="secondary">{t("view.practice")}</ButtonLink>}
                <Button variant="secondary" onClick={() => window.print()}>{t("view.print")}</Button>
                {user ? <Button variant="secondary" onClick={() => setReportOpen((o) => !o)} aria-expanded={reportOpen}>{t("view.report")}</Button>
                  : <Link href="/signin/" className="inline-flex min-h-11 items-center text-link underline underline-offset-4">{t("auth.signin")}</Link>}
              </div>
              {reportOpen && (
                <div className="space-y-2">
                  <TextAreaField label={t("view.reportLabel")} value={reportText} maxLength={1000} onChange={(e) => setReportText(e.target.value)} />
                  <Button onClick={sendReport}>{t("view.reportSend")}</Button>
                </div>
              )}
              {notice && <Notice>{notice}</Notice>}
            </div>
          )}
        </aside>
      </div>

      {/* Only this is printed: the final drawing, in ink */}
      <div className="print-only" aria-hidden="true">
        <h1 style={{ fontSize: "20pt", marginBottom: "8mm" }}>{drawingTitle}</h1>
        <DrawingSvg {...common} step={total} mode="final" weight={1} className="w-full" />
      </div>
    </div>
  );
}
