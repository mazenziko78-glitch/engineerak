"use client";
import { useI18n } from "@/i18n";
import { getSupabase } from "@/lib/supabase";
import { ButtonLink } from "../ui/Button";
import { CrudView, type CrudConfig, type Option, type Row } from "./Crud";

const s = (v: unknown) => String(v ?? "");
const labelOf = (opts: Option[] | undefined, id: unknown) => opts?.find((o) => o.value === id)?.label ?? "";

async function subjectOptions(): Promise<Option[]> {
  const { data } = await getSupabase()!.from("subjects").select("id,name_en").is("deleted_at", null).order("sort_order");
  return (data ?? []).map((r: { id: string; name_en: string }) => ({ value: r.id, label: r.name_en }));
}
async function topicOptions(): Promise<Option[]> {
  const { data } = await getSupabase()!.from("topics").select("id,name_en,subject:subjects(name_en)").is("deleted_at", null).order("sort_order");
  return ((data ?? []) as unknown as { id: string; name_en: string; subject: { name_en: string } | { name_en: string }[] | null }[]).map((r) => {
    const sub = Array.isArray(r.subject) ? r.subject[0] : r.subject;
    return { value: r.id, label: `${sub?.name_en ?? "?"} — ${r.name_en}` };
  });
}
async function teacherOptions(): Promise<Option[]> {
  const { data } = await getSupabase()!.from("teachers").select("id,name").is("deleted_at", null).order("name");
  return (data ?? []).map((r: { id: string; name: string }) => ({ value: r.id, label: r.name }));
}
async function sheetOptions(): Promise<Option[]> {
  const { data } = await getSupabase()!.from("sheets").select("id,title_en").is("deleted_at", null).order("sheet_number");
  return (data ?? []).map((r: { id: string; title_en: string }) => ({ value: r.id, label: r.title_en }));
}

const subjects: CrudConfig = {
  table: "subjects", select: "id,name_en,name_ar,slug,sort_order", orderBy: "sort_order", reorderGroup: () => "all",
  fields: [
    { key: "name_en", label: "admin.f.nameEn", type: "text", required: true },
    { key: "name_ar", label: "admin.f.nameAr", type: "text", required: true, dir: "rtl" },
    { key: "slug", label: "admin.f.slug", type: "text", required: true, dir: "ltr", hint: "admin.dr.slugHint" },
  ],
  title: (r) => s(r.name_en), subtitle: (r) => `${s(r.name_ar)} · ${s(r.slug)}`,
};
const topics: CrudConfig = {
  table: "topics", select: "id,subject_id,name_en,name_ar,sort_order", orderBy: "sort_order", lookups: { subjects: subjectOptions },
  reorderGroup: (r) => s(r.subject_id),
  groupLabel: (r, lk) => labelOf(lk.subjects, r.subject_id),
  fields: [
    { key: "subject_id", label: "admin.f.subject", type: "select", lookup: "subjects", required: true },
    { key: "name_en", label: "admin.f.nameEn", type: "text", required: true },
    { key: "name_ar", label: "admin.f.nameAr", type: "text", required: true, dir: "rtl" },
  ],
  title: (r) => s(r.name_en), subtitle: (r) => s(r.name_ar),
};
const teachers: CrudConfig = {
  table: "teachers", select: "id,name,photo_url,university,subject,bio_en,bio_ar,is_visible", orderBy: "name",
  fields: [
    { key: "name", label: "admin.f.teacherName", type: "text", required: true },
    { key: "photo_url", label: "admin.f.photo", type: "image" },
    { key: "university", label: "auth.university", type: "text" },
    { key: "subject", label: "lib.subject", type: "text" },
    { key: "bio_en", label: "admin.f.bioEn", type: "textarea" },
    { key: "bio_ar", label: "admin.f.bioAr", type: "textarea", dir: "rtl" },
    { key: "is_visible", label: "admin.f.visible", type: "bool" },
  ],
  title: (r) => s(r.name), subtitle: (r) => [r.university, r.subject].filter(Boolean).join(" · "),
  badges: (r) => [{ key: r.is_visible ? "admin.published" : "admin.draft", solid: !!r.is_visible }],
};
const partners: CrudConfig = {
  table: "partners", select: "id,name,logo_url,url,description_en,description_ar,is_visible", orderBy: "name",
  fields: [
    { key: "name", label: "admin.f.teacherName", type: "text", required: true },
    { key: "logo_url", label: "admin.f.logo", type: "image" },
    { key: "url", label: "admin.f.url", type: "text", dir: "ltr" },
    { key: "description_en", label: "admin.f.descEn", type: "textarea" },
    { key: "description_ar", label: "admin.f.descAr", type: "textarea", dir: "rtl" },
    { key: "is_visible", label: "admin.f.visible", type: "bool" },
  ],
  title: (r) => s(r.name), subtitle: (r) => s(r.url),
  badges: (r) => [{ key: r.is_visible ? "admin.published" : "admin.draft", solid: !!r.is_visible }],
};
// A playlist = the lessons of one teacher in one subject topic. The up/down buttons reorder inside it.
const lessons: CrudConfig = {
  table: "lessons", stampAuthor: true, orderBy: "sort_order",
  select: "id,topic_id,teacher_id,title_en,title_ar,youtube_id,body_en,body_ar,related_sheet_ids,links,is_published,is_premium,sort_order",
  lookups: { topics: topicOptions, teachers: teacherOptions, sheets: sheetOptions },
  reorderGroup: (r) => `${s(r.topic_id)}|${s(r.teacher_id)}`,
  groupLabel: (r, lk) => `${labelOf(lk.topics, r.topic_id)} · ${labelOf(lk.teachers, r.teacher_id) || "Engineerak"}`,
  fields: [
    { key: "topic_id", label: "admin.f.topic", type: "select", lookup: "topics", required: true },
    { key: "teacher_id", label: "admin.f.teacher", type: "select", lookup: "teachers" },
    { key: "title_en", label: "admin.f.titleEn", type: "text", required: true },
    { key: "title_ar", label: "admin.f.titleAr", type: "text", dir: "rtl" },
    { key: "youtube_id", label: "admin.f.video", type: "youtube", dir: "ltr", hint: "admin.f.videoHint" },
    { key: "related_sheet_ids", label: "admin.f.sheets", type: "multiselect", lookup: "sheets" },
    { key: "body_en", label: "admin.f.bodyEn", type: "textarea", preview: true },
    { key: "body_ar", label: "admin.f.bodyAr", type: "textarea", dir: "rtl", preview: true },
    { key: "links", label: "admin.f.links", type: "links" },
    { key: "is_published", label: "admin.f.publish", type: "bool" },
    { key: "is_premium", label: "admin.f.premium", type: "bool" },
  ],
  title: (r) => s(r.title_en),
  subtitle: (r) => (r.youtube_id ? `youtu.be/${s(r.youtube_id)}` : ""),
  badges: (r) => [{ key: r.is_published ? "admin.published" : "admin.draft", solid: !!r.is_published }, ...(r.is_premium ? [{ key: "admin.premium" as const }] : [])],
};

const sheets: CrudConfig = {
  table: "sheets", stampAuthor: true, orderBy: "sheet_number",
  select: "id,title_en,title_ar,subject_id,sheet_number,university,mode,difficulty,is_published,is_premium",
  lookups: { subjects: subjectOptions },
  fields: [
    { key: "title_en", label: "admin.f.titleEn", type: "text", required: true },
    { key: "title_ar", label: "admin.f.titleAr", type: "text", dir: "rtl" },
    { key: "subject_id", label: "admin.f.subject", type: "select", lookup: "subjects" },
    { key: "sheet_number", label: "sheet.number", type: "number", emptyNull: true, dir: "ltr" },
    { key: "university", label: "auth.university", type: "text" },
    { key: "mode", label: "admin.f.mode", type: "select", optionKeys: [{ value: "practice", label: "sheet.mode.practice" }, { value: "assignment", label: "sheet.mode.assignment" }] },
    { key: "difficulty", label: "diff.label", type: "select", optionKeys: [{ value: "easy", label: "diff.easy" }, { value: "medium", label: "diff.medium" }, { value: "hard", label: "diff.hard" }] },
    { key: "is_published", label: "admin.f.publish", type: "bool" },
    { key: "is_premium", label: "admin.f.premium", type: "bool" },
  ],
  title: (r) => s(r.title_en),
  subtitle: (r, lk) => [r.sheet_number != null ? `#${s(r.sheet_number)}` : "", labelOf(lk.subjects, r.subject_id), s(r.mode)].filter(Boolean).join(" · "),
  badges: (r) => [{ key: r.is_published ? "admin.published" : "admin.draft", solid: !!r.is_published }, ...(r.is_premium ? [{ key: "admin.premium" as const }] : [])],
  rowActions: (r, t) => <ButtonLink href={`/admin/sheets/questions/?s=${r.id}`} variant="secondary">{t("admin.sheets.questions")}</ButtonLink>,
};

export function SubjectsAdmin() {
  const { t } = useI18n();
  return (
    <div className="space-y-10">
      <CrudView config={subjects} heading={t("admin.nav.subjects")} />
      <CrudView config={topics} heading={t("admin.f.topic")} />
    </div>
  );
}
export const SheetsAdmin = () => <CrudView config={sheets} />;
export const TeachersAdmin = () => <CrudView config={teachers} />;
export const PartnersAdmin = () => <CrudView config={partners} />;
export const LessonsAdmin = () => <CrudView config={lessons} />;
export type { Row };
