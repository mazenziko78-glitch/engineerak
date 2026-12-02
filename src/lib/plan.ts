import type { Profile } from "./auth";

/** Premium counts only until its end date (no end date = no limit). The database applies the same rule. */
export const isPremium = (p: Pick<Profile, "plan" | "plan_until"> | null | undefined) =>
  !!p && p.plan === "premium" && (!p.plan_until || new Date(p.plan_until) > new Date());
