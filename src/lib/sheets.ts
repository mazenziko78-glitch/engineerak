import type { MessageKey } from "@/i18n/en";
import { getSupabase } from "./supabase";

export interface SheetRow {
  id: string; title_en: string; title_ar: string | null; subject_id: string | null;
  sheet_number: number | null; university: string | null; mode: "practice" | "assignment"; difficulty: string;
}
export interface QuestionRow {
  id: string; sheet_id: string; sort_order: number; type: string;
  prompt_en: string; prompt_ar: string | null; image_url: string | null; options: unknown;
  hint_en: string | null; hint_ar: string | null; max_attempts: number;
  linked_drawing_id: string | null; linked_step: number | null; parent_question_id: string | null;
}
export interface Option { id: string; text_en?: string; text_ar?: string; image_url?: string }
/** What the check_answer function returns. The correct answer and solution are null until revealed. */
export interface CheckResult {
  is_correct: boolean | null; attempt_number: number; attempts_left: number;
  explanation: { en?: string; ar?: string } | null; revealed: boolean;
  correct_answer: { value?: unknown } | null; solution_en: string | null; solution_ar: string | null;
  unit: string | null; tolerance: number | null;
}

/** Every question type the player knows. */
export const SUPPORTED_TYPES = new Set(["mcq", "true_false", "numeric", "order_steps", "multipart", "drawing"]);
/** Types graded by the database (drawing is a self-check, multipart is graded through its parts). */
export const GRADED_TYPES = new Set(["mcq", "true_false", "numeric", "order_steps"]);

/** A top-level question with its parts (a, b, c) when it is multipart. */
export interface TreeItem { q: QuestionRow; parts: QuestionRow[] }
export function buildTree(all: QuestionRow[]): { items: TreeItem[]; hidden: number } {
  const top = all.filter((q) => !q.parent_question_id);
  const partsOf = (id: string) => all.filter((q) => q.parent_question_id === id && SUPPORTED_TYPES.has(q.type) && q.type !== "multipart");
  const items = top
    .filter((q) => SUPPORTED_TYPES.has(q.type))
    .map((q) => ({ q, parts: q.type === "multipart" ? partsOf(q.id) : [] }))
    .filter((it) => it.q.type !== "multipart" || it.parts.length > 0);
  return { items, hidden: top.length - items.length };
}

export const parseOptions = (o: unknown): Option[] =>
  Array.isArray(o) ? (o.filter((x) => x && typeof (x as Option).id === "string") as Option[]) : [];

export function uuid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
}

/** Accepts Arabic-Indic digits and comma decimals: "٤٥,٥" -> 45.5. Returns null when it isn't a number. */
export function normalizeNumber(raw: string): number | null {
  const digits = "٠١٢٣٤٥٦٧٨٩";
  const s = raw.trim().replace(/[٠-٩]/g, (d) => String(digits.indexOf(d))).replace(/[٫,]/g, ".").replace(/\s/g, "");
  return /^-?\d*\.?\d+$/.test(s) ? Number(s) : null;
}

export const fmtTime = (ms: number) => {
  const s = Math.round(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

function errorKey(message: string): MessageKey {
  if (message.includes("Sign in")) return "sheet.guestCheck";
  if (message.includes("Enter a number")) return "sheet.enterNumber";
  if (message.includes("No attempts")) return "sheet.noAttempts";
  return "auth.error.generic";
}

export type CheckOutcome = { ok: true; result: CheckResult } | { ok: false; key: MessageKey };

/** The ONLY way answers are graded: the database function check_answer. The browser never sees the answer key. */
export async function checkAnswer(a: { questionId: string; answer?: unknown; runId: string; timeMs?: number; showAnswer?: boolean }): Promise<CheckOutcome> {
  const sb = getSupabase();
  if (!sb) return { ok: false, key: "auth.error.notConfigured" };
  const { data, error } = await sb.rpc("check_answer", {
    p_question_id: a.questionId, p_answer: a.answer ?? null, p_run_id: a.runId,
    p_time_ms: a.timeMs != null ? Math.round(a.timeMs) : null, p_show_answer: !!a.showAnswer,
  });
  if (error) return { ok: false, key: errorKey(error.message) };
  return { ok: true, result: data as CheckResult };
}

// ---------- reading sheets (public content, cached for the visit) ----------
export const SHEET_PAGE = 20;
export interface SheetFilters { subject: string; number: string; university: string; difficulty: string }
const listCache = new Map<string, { rows: SheetRow[]; hasMore: boolean }>();
const clean = (s: string) => s.replace(/[%,()*\\]/g, " ").trim();
const COLS = "id,title_en,title_ar,subject_id,sheet_number,university,mode,difficulty";

export async function listSheets(f: SheetFilters, page: number) {
  const key = JSON.stringify([f, page]);
  const hit = listCache.get(key);
  if (hit) return hit;
  const sb = getSupabase();
  if (!sb) throw new Error("not configured");
  let q = sb.from("sheets").select(COLS).is("deleted_at", null);
  if (f.difficulty) q = q.eq("difficulty", f.difficulty);
  if (f.subject) q = q.eq("subject_id", f.subject);
  const n = parseInt(f.number, 10);
  if (Number.isFinite(n)) q = q.eq("sheet_number", n);
  if (clean(f.university)) q = q.ilike("university", `%${clean(f.university)}%`);
  const from = page * SHEET_PAGE;
  const { data, error } = await q.order("sheet_number", { ascending: true, nullsFirst: false }).order("created_at", { ascending: false }).range(from, from + SHEET_PAGE);
  if (error) throw error;
  const all = (data ?? []) as SheetRow[];
  const res = { rows: all.slice(0, SHEET_PAGE), hasMore: all.length > SHEET_PAGE };
  listCache.set(key, res);
  return res;
}

/** Number of top-level questions per sheet. */
export async function questionCounts(ids: string[]): Promise<Record<string, number>> {
  const sb = getSupabase();
  if (!sb || !ids.length) return {};
  const { data } = await sb.from("questions").select("sheet_id").in("sheet_id", ids).is("parent_question_id", null).is("deleted_at", null);
  const m: Record<string, number> = {};
  (data ?? []).forEach((r: { sheet_id: string }) => { m[r.sheet_id] = (m[r.sheet_id] ?? 0) + 1; });
  return m;
}

export async function getSheet(id: string) {
  const sb = getSupabase();
  if (!sb) throw new Error("not configured");
  const { data: sheet, error } = await sb.from("sheets").select(COLS).eq("id", id).is("deleted_at", null).maybeSingle();
  if (error) throw error;
  if (!sheet) return null;
  const { data: qs, error: e2 } = await sb.from("questions")
    .select("id,sheet_id,sort_order,type,prompt_en,prompt_ar,image_url,options,hint_en,hint_ar,max_attempts,linked_drawing_id,linked_step,parent_question_id")
    .eq("sheet_id", id).is("deleted_at", null).order("sort_order");
  if (e2) throw e2;
  return { sheet: sheet as SheetRow, questions: (qs ?? []) as QuestionRow[] };
}
