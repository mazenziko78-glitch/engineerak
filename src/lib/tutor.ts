/**
 * Typed bridge to the Engineerak AI tutor widget (public/tutor/engineerak-tutor.js).
 * Safe to call before the script has loaded: calls are queued and replayed. Does nothing during the static build.
 *
 * Privacy rule for context: only send what the student has ALREADY been shown (their attempt, the sheet's
 * "why it's wrong" text, a hint, or a solution that was revealed). Never send an answer key that is still hidden.
 */
export type TutorLang = "en" | "ar";

export interface TutorContext {
  pageType?: "lesson" | "sheet" | "drawing" | "general";
  /** Sheet or drawing title, in the UI language. */
  title?: string;
  topic?: string;
  questionType?: "mcq" | "true_false" | "numeric" | "order_steps" | "multipart" | "drawing";
  question?: string;
  /** Option texts in display order (mcq / true_false / order_steps). */
  options?: string[];
  /** What the student chose or typed, as text. */
  studentAnswer?: string;
  /** e.g. "2 of 3" */
  attempt?: string;
  /** The sheet's own explanation of why the answer is wrong (shown to the student). */
  explanationShown?: string;
  hintShown?: string;
  /** Only when the student has already revealed the answer / solution. */
  revealedAnswer?: string;
  revealedSolution?: string;
  step?: { n: number | string; title?: string } | string;
  stepText?: string;
  stepTip?: string;
  stepMistake?: string;
  projection?: "first-angle" | "third-angle";
}

type Call = [string, unknown?];
type Api = Record<string, (arg?: unknown) => unknown>;

declare global {
  interface Window {
    EngineerakTutor?: Api;
    __ekTutorQ?: Call[] | { push(c: Call): void };
  }
}

function call(method: string, arg?: unknown) {
  if (typeof window === "undefined") return;
  const api = window.EngineerakTutor;
  if (api && typeof api[method] === "function") { api[method](arg); return; }
  const q = (window.__ekTutorQ = window.__ekTutorQ || []);
  (q as { push(c: Call): void }).push([method, arg]);
}

// Page-level context (sheet title, current drawing step). Set by the page, merged into every button's context.
let pageCtx: TutorContext = {};
export function setPageContext(ctx: TutorContext) {
  pageCtx = ctx;
  call("setContext", ctx);
}

const merge = (c?: TutorContext): TutorContext => ({ ...pageCtx, ...(c ?? {}) });

export const openTutor = (o: { lang?: TutorLang; context?: TutorContext } = {}) => call("open", { lang: o.lang, context: merge(o.context) });
export const explainWrong = (o: { lang?: TutorLang; context?: TutorContext }) => call("explainWrong", { lang: o.lang, context: merge(o.context) });
export const explainStep = (o: { lang?: TutorLang; context?: TutorContext }) => call("explainStep", { lang: o.lang, context: merge(o.context) });
export const setTutorVisible = (v: boolean) => call("setVisible", v);
