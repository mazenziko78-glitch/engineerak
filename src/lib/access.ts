/**
 * Guest limits (5.3). These are a sign-up NUDGE, not security: published content is public by design,
 * so a technical visitor can still read it. Real protection (answers, other users' data) is RLS.
 */
export const GUEST_LIMITS = { freeSteps: 2, freeQuestions: 1 } as const;

/** Step numbers are 1-based. */
export const canSeeStep = (step: number, signedIn: boolean) => signedIn || step <= GUEST_LIMITS.freeSteps;
/** Question index is 0-based. */
export const canSeeQuestion = (index: number, signedIn: boolean) => signedIn || index < GUEST_LIMITS.freeQuestions;

/** Reads ?next=/some/path from the address bar. Only same-site paths are accepted (no open redirects). */
export function readNext(fallback = "/dashboard/"): string {
  const n = new URLSearchParams(window.location.search).get("next");
  return n && n.startsWith("/") && !n.startsWith("//") ? n : fallback;
}
