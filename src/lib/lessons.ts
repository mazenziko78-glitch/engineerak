import { getSupabase } from "./supabase";
import { validateDrawing } from "./drawing/schema";
import type { DrawingCard, DrawingRow, Subject } from "./drawings";
import { listSubjects } from "./drawings";
import type { SheetRow } from "./sheets";

export interface TopicRow { id: string; subject_id: string; name_en: string; name_ar: string; sort_order: number }
export interface LessonLite { id: string; topic_id: string | null; title_en: string; title_ar: string | null; sort_order: number; teacher_id: string | null }
export interface TeacherLite { id: string; name: string; photo_url: string | null; university: string | null }
export interface LessonFull extends LessonLite {
  youtube_id: string | null; body_en: string | null; body_ar: string | null;
  related_drawing_ids: string[]; related_sheet_ids: string[]; links: unknown; teacher: TeacherLite | null;
}
export interface LessonLink { title_en?: string; title_ar?: string; url: string }
export interface TeacherFull extends TeacherLite { subject: string | null; bio_en: string | null; bio_ar: string | null }
export interface PartnerRow { id: string; name: string; logo_url: string | null; url: string | null }

/** Only http(s) links are shown, so a bad row can never inject a javascript: link. */
export const parseLinks = (v: unknown): LessonLink[] =>
  Array.isArray(v) ? (v.filter((x) => x && typeof (x as LessonLink).url === "string" && /^https?:\/\//.test((x as LessonLink).url)) as LessonLink[]) : [];
export const isYouTubeId = (s: string | null): s is string => !!s && /^[\w-]{6,20}$/.test(s);

export interface LessonTree { subjects: Subject[]; topics: TopicRow[]; lessons: LessonLite[]; teachers: TeacherLite[] }
let tree: LessonTree | null = null;

/** Subject -> Topic -> Lesson, cached for the visit. */
export async function getLessonTree() {
  if (tree) return tree;
  const sb = getSupabase();
  if (!sb) throw new Error("not configured");
  const [subjects, t, l, tc] = await Promise.all([
    listSubjects(),
    sb.from("topics").select("id,subject_id,name_en,name_ar,sort_order").is("deleted_at", null).order("sort_order"),
    sb.from("lessons").select("id,topic_id,title_en,title_ar,sort_order,teacher_id").is("deleted_at", null).order("sort_order"),
    sb.from("teachers").select("id,name,photo_url,university").is("deleted_at", null), // RLS returns only visible teachers
  ]);
  if (t.error) throw t.error;
  if (l.error) throw l.error;
  tree = { subjects, topics: (t.data ?? []) as TopicRow[], lessons: (l.data ?? []) as LessonLite[], teachers: (tc.data ?? []) as TeacherLite[] };
  return tree;
}

export async function getLesson(id: string): Promise<LessonFull | null> {
  const sb = getSupabase();
  if (!sb) throw new Error("not configured");
  const { data, error } = await sb.from("lessons")
    .select("id,topic_id,title_en,title_ar,sort_order,teacher_id,youtube_id,body_en,body_ar,related_drawing_ids,related_sheet_ids,links,teacher:teachers(id,name,photo_url,university)")
    .eq("id", id).is("deleted_at", null).maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const row = data as unknown as LessonFull & { teacher: TeacherLite | TeacherLite[] | null };
  return { ...row, teacher: Array.isArray(row.teacher) ? row.teacher[0] ?? null : row.teacher };
}

const CARD_COLS = "id,slug,title_en,title_ar,type,difficulty,sheet_code,university,step_count,data";
function toCards(rows: DrawingRow[]): DrawingCard[] {
  return rows.map(({ data, ...rest }) => { const v = validateDrawing(data); return { ...rest, drawing: v.ok ? v.data : null }; });
}
export async function getDrawingCards(ids: string[]): Promise<DrawingCard[]> {
  const sb = getSupabase();
  if (!sb || !ids.length) return [];
  const { data } = await sb.from("drawings").select(CARD_COLS).in("id", ids).is("deleted_at", null);
  return toCards((data ?? []) as DrawingRow[]);
}
export async function getSheetsByIds(ids: string[]): Promise<SheetRow[]> {
  const sb = getSupabase();
  if (!sb || !ids.length) return [];
  const { data } = await sb.from("sheets").select("id,title_en,title_ar,subject_id,sheet_number,university,mode,difficulty").in("id", ids).is("deleted_at", null);
  return (data ?? []) as SheetRow[];
}

export async function listTeachers(): Promise<{ teachers: TeacherFull[]; lessons: LessonLite[] & { teacher_id?: string }[] }> {
  const sb = getSupabase();
  if (!sb) throw new Error("not configured");
  const { data, error } = await sb.from("teachers").select("id,name,photo_url,university,subject,bio_en,bio_ar").is("deleted_at", null).order("name");
  if (error) throw error;
  const teachers = (data ?? []) as TeacherFull[];
  if (!teachers.length) return { teachers, lessons: [] };
  const l = await sb.from("lessons").select("id,topic_id,title_en,title_ar,sort_order,teacher_id").in("teacher_id", teachers.map((t) => t.id)).is("deleted_at", null);
  return { teachers, lessons: (l.data ?? []) as (LessonLite & { teacher_id?: string })[] };
}

/** Home page extras (all optional: any empty list simply hides its section). */
export async function getHomeData() {
  const sb = getSupabase();
  if (!sb) throw new Error("not configured");
  const [d, s, l, p] = await Promise.all([
    sb.from("drawings").select(CARD_COLS).is("deleted_at", null).order("view_count", { ascending: false }).order("created_at", { ascending: false }).limit(3),
    sb.from("sheets").select("id,title_en,title_ar,subject_id,sheet_number,university,mode,difficulty").is("deleted_at", null).order("sheet_number", { ascending: true, nullsFirst: false }).limit(3),
    sb.from("lessons").select("id,topic_id,title_en,title_ar,sort_order,teacher_id").is("deleted_at", null).order("created_at", { ascending: false }).limit(3),
    sb.from("partners").select("id,name,logo_url,url").is("deleted_at", null).order("name"),
  ]);
  return {
    drawings: toCards((d.data ?? []) as DrawingRow[]),
    sheets: (s.data ?? []) as SheetRow[],
    lessons: (l.data ?? []) as LessonLite[],
    partners: (p.data ?? []) as PartnerRow[],
  };
}

/** A teacher's ordered videos for one subject. teacher = null means lessons made by Engineerak itself. */
export interface Playlist { key: string; teacher: TeacherLite | null; lessons: LessonLite[] }

export function playlistsFor(tr: LessonTree, subjectId: string): Playlist[] {
  const topics = tr.topics.filter((t) => t.subject_id === subjectId).sort((a, b) => a.sort_order - b.sort_order);
  const rank = new Map(topics.map((t, i) => [t.id, i]));
  const lessons = tr.lessons
    .filter((l) => l.topic_id && rank.has(l.topic_id))
    .sort((a, b) => (rank.get(a.topic_id!)! - rank.get(b.topic_id!)!) || a.sort_order - b.sort_order);
  const groups = new Map<string, Playlist>();
  for (const l of lessons) {
    const teacher = l.teacher_id ? tr.teachers.find((t) => t.id === l.teacher_id) ?? null : null;
    const key = teacher?.id ?? "none";
    if (!groups.has(key)) groups.set(key, { key, teacher, lessons: [] });
    groups.get(key)!.lessons.push(l);
  }
  return [...groups.values()].sort((a, b) => (a.teacher ? 0 : 1) - (b.teacher ? 0 : 1) || (a.teacher?.name ?? "").localeCompare(b.teacher?.name ?? ""));
}

export function subjectOfLesson(tr: LessonTree, lesson: { topic_id: string | null }): Subject | null {
  const topic = tr.topics.find((t) => t.id === lesson.topic_id);
  return topic ? tr.subjects.find((s) => s.id === topic.subject_id) ?? null : null;
}
