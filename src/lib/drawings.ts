import type { MessageKey } from "@/i18n/en";
import { getSupabase } from "./supabase";
import { validateDrawing, type Drawing, type DrawingIssue } from "./drawing/schema";

export const PAGE_SIZE = 20;

export interface DrawingRow {
  id: string; slug: string; title_en: string; title_ar: string | null;
  type: string; difficulty: string; sheet_code: string | null; university: string | null;
  step_count: number; is_premium?: boolean; data: unknown;
}
export interface DrawingCard extends Omit<DrawingRow, "data"> { drawing: Drawing | null }
export interface Subject { id: string; slug: string; name_en: string; name_ar: string }

export interface ListParams { q: string; type: string; difficulty: string; subject: string; sheet: string; university: string; sort: "newest" | "views" | "easiest"; page: number }

export const typeKey: Record<string, MessageKey> = {
  geometric: "type.geometric", orthographic: "type.orthographic", isometric: "type.isometric",
  sections: "type.sections", missing_view: "type.missing_view", dimensioning: "type.dimensioning",
};
export const diffKey: Record<string, MessageKey> = { easy: "diff.easy", medium: "diff.medium", hard: "diff.hard" };

// Public content is cached in memory for the visit (free-tier guardrail: fewer requests).
const listCache = new Map<string, { rows: DrawingCard[]; hasMore: boolean }>();
const oneCache = new Map<string, { row: DrawingRow; drawing: Drawing | null; errors: DrawingIssue[] }>();
let subjectsCache: Subject[] | null = null;

const LIST_COLUMNS = "id,slug,title_en,title_ar,type,difficulty,sheet_code,university,step_count,data";
// Strip characters that have a meaning inside PostgREST filter strings.
const clean = (s: string) => s.replace(/[%,()*\\]/g, " ").trim();

export async function listDrawings(p: ListParams): Promise<{ rows: DrawingCard[]; hasMore: boolean }> {
  const key = JSON.stringify(p);
  const hit = listCache.get(key);
  if (hit) return hit;
  const sb = getSupabase();
  if (!sb) throw new Error("not configured");

  let q = sb.from("drawings").select(LIST_COLUMNS).is("deleted_at", null);
  if (p.type) q = q.eq("type", p.type);
  if (p.difficulty) q = q.eq("difficulty", p.difficulty);
  if (p.subject) q = q.eq("subject_id", p.subject);
  if (clean(p.sheet)) q = q.ilike("sheet_code", `%${clean(p.sheet)}%`);
  if (clean(p.university)) q = q.ilike("university", `%${clean(p.university)}%`);
  const s = clean(p.q);
  if (s) q = q.or(`title_en.ilike.%${s}%,title_ar.ilike.%${s}%,sheet_code.ilike.%${s}%`);
  if (p.sort === "views") q = q.order("view_count", { ascending: false });
  else if (p.sort === "easiest") q = q.order("difficulty_rank", { ascending: true });
  q = q.order("created_at", { ascending: false });
  const from = p.page * PAGE_SIZE;
  const { data, error } = await q.range(from, from + PAGE_SIZE); // one extra row tells us if there is a next page
  if (error) throw error;

  const all = (data ?? []) as DrawingRow[];
  const result = {
    hasMore: all.length > PAGE_SIZE,
    rows: all.slice(0, PAGE_SIZE).map(({ data: json, ...rest }) => {
      const v = validateDrawing(json);
      return { ...rest, drawing: v.ok ? v.data : null };
    }),
  };
  listCache.set(key, result);
  return result;
}

export async function listSubjects(): Promise<Subject[]> {
  if (subjectsCache) return subjectsCache;
  const sb = getSupabase();
  if (!sb) return [];
  const { data } = await sb.from("subjects").select("id,slug,name_en,name_ar").order("sort_order");
  subjectsCache = (data ?? []) as Subject[];
  return subjectsCache;
}

/** Returns null when the drawing doesn't exist or isn't visible to this visitor (RLS decides). */
export async function getDrawing(slug: string) {
  const hit = oneCache.get(slug);
  if (hit) return hit;
  const sb = getSupabase();
  if (!sb) throw new Error("not configured");
  const { data, error } = await sb.from("drawings").select("id,slug,title_en,title_ar,type,difficulty,sheet_code,university,step_count,is_premium,data").eq("slug", slug).is("deleted_at", null).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const row = data as DrawingRow;
  const v = validateDrawing(row.data);
  const entry = { row, drawing: v.ok ? v.data : null, errors: v.ok ? [] : v.errors };
  oneCache.set(slug, entry);
  return entry;
}

const viewed = new Set<string>();
/** Counts one view per drawing per visit. */
export function countView(slug: string) {
  if (viewed.has(slug)) return;
  viewed.add(slug);
  void getSupabase()?.rpc("increment_view", { p_slug: slug });
}

/** Used by drawing self-check questions, which link to a drawing by id. */
export async function getDrawingById(id: string) {
  const sb = getSupabase();
  if (!sb) throw new Error("not configured");
  const { data, error } = await sb.from("drawings").select("id,slug,title_en,title_ar,type,difficulty,sheet_code,university,step_count,is_premium,data").eq("id", id).is("deleted_at", null).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const row = data as DrawingRow;
  const v = validateDrawing(row.data);
  return { row, drawing: v.ok ? v.data : null, errors: v.ok ? [] : v.errors };
}
