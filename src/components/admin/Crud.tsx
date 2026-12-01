"use client";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { useI18n, type MessageKey } from "@/i18n";
import { useAuth } from "@/lib/auth";
import { compressImage } from "@/lib/image";
import { uuid } from "@/lib/sheets";
import { getSupabase } from "@/lib/supabase";
import { Button } from "../ui/Button";
import { Chip } from "../ui/Chip";
import { Notice, SelectField, TextAreaField, TextField } from "../ui/Field";

// Markdown preview is only fetched when an editor asks for it.
const LessonMarkdown = dynamic(() => import("../ui/LessonMarkdown").then((m) => m.LessonMarkdown), { ssr: false });

export type Row = Record<string, unknown> & { id: string };
export interface Option { value: string; label: string }
export type Lookups = Record<string, Option[]>;
export type FieldType = "text" | "textarea" | "number" | "bool" | "image" | "select" | "multiselect" | "youtube" | "links";
export interface Field {
  key: string; label: MessageKey; type: FieldType; required?: boolean; dir?: "ltr" | "rtl"; lookup?: string; hint?: MessageKey; preview?: boolean;
  /** Fixed choices for a select (first one is the default for new rows). */
  optionKeys?: { value: string; label: MessageKey }[];
  /** Empty number saves as null instead of 0. */
  emptyNull?: boolean;
}
export interface CrudConfig {
  table: string; select: string; orderBy: string; fields: Field[];
  title: (r: Row, lk: Lookups) => string;
  subtitle?: (r: Row, lk: Lookups) => string;
  /** Heading printed when this changes between rows (e.g. a playlist). */
  groupLabel?: (r: Row, lk: Lookups) => string;
  lookups?: Record<string, () => Promise<Option[]>>;
  /** Rows with the same value can be reordered with the up/down buttons (sort_order). */
  reorderGroup?: (r: Row) => string;
  stampAuthor?: boolean;
  badges?: (r: Row) => { key: MessageKey; solid?: boolean }[];
  rowActions?: (r: Row, t: (k: MessageKey) => string) => ReactNode;
}
interface LinkRow { title_en: string; title_ar: string; url: string }

/** Pulls the video id out of a YouTube link (watch, youtu.be, embed, shorts) or accepts a bare id. */
export function parseYouTube(input: string): string | null {
  const s = input.trim();
  const m = s.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([A-Za-z0-9_-]{6,20})/);
  if (m) return m[1];
  return /^[A-Za-z0-9_-]{6,20}$/.test(s) ? s : null;
}

function ImageField({ label, value, folder, onChange }: { label: string; value: string | null; folder: string; onChange: (v: string | null) => void }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState(false);
  async function pick(file: File) {
    const sb = getSupabase();
    if (!sb) return;
    setBusy(true); setBad(false);
    try {
      const c = await compressImage(file);
      const path = `${folder}/${uuid()}.${c.ext}`;
      const { error } = await sb.storage.from("public-media").upload(path, c.blob, { contentType: c.blob.type });
      if (error) throw error;
      onChange(sb.storage.from("public-media").getPublicUrl(path).data.publicUrl);
    } catch { setBad(true); }
    setBusy(false);
  }
  return (
    <div className="space-y-2">
      <p className="font-semibold">{label}</p>
      {value && <img src={value} alt="" className="h-24 w-24 border-2 border-fg object-cover" />}
      <div className="flex flex-wrap gap-2">
        <label className="inline-flex min-h-11 cursor-pointer items-center border-2 border-dashed border-muted px-4 font-semibold focus-within:outline focus-within:outline-[3px] focus-within:outline-orange hover:border-orange">
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) void pick(f); e.target.value = ""; }} />
          {busy ? t("admin.uploading") : t("admin.chooseImage")}
        </label>
        {value && <Button variant="secondary" onClick={() => onChange(null)}>{t("admin.removeImage")}</Button>}
      </div>
      {bad && <Notice>{t("auth.error.generic")}</Notice>}
    </div>
  );
}

function LinksEditor({ label, value, onChange }: { label: string; value: LinkRow[]; onChange: (v: LinkRow[]) => void }) {
  const { t } = useI18n();
  const set = (i: number, k: keyof LinkRow, v: string) => onChange(value.map((r, j) => (j === i ? { ...r, [k]: v } : r)));
  return (
    <fieldset className="space-y-3">
      <legend className="font-semibold">{label}</legend>
      {value.map((r, i) => (
        <div key={i} className="grid gap-2 border-2 border-dashed border-muted p-3 md:grid-cols-3">
          <TextField label={`${t("admin.f.linkTitle")} (EN)`} dir="ltr" value={r.title_en} onChange={(e) => set(i, "title_en", e.target.value)} />
          <TextField label={`${t("admin.f.linkTitle")} (AR)`} dir="rtl" value={r.title_ar} onChange={(e) => set(i, "title_ar", e.target.value)} />
          <TextField label={t("admin.f.linkUrl")} dir="ltr" placeholder="https://…" value={r.url} onChange={(e) => set(i, "url", e.target.value)} />
          <Button variant="secondary" onClick={() => onChange(value.filter((_, j) => j !== i))}>{t("admin.delete")}</Button>
        </div>
      ))}
      <Button variant="secondary" onClick={() => onChange([...value, { title_en: "", title_ar: "", url: "" }])}>{t("admin.f.addLink")}</Button>
    </fieldset>
  );
}

const blank = (f: Field): unknown => (f.type === "select" && f.optionKeys ? f.optionKeys[0].value : f.type === "bool" ? false : f.type === "multiselect" ? [] : f.type === "links" ? [] : f.type === "image" ? null : "");
function initial(config: CrudConfig, row: Row | null): Record<string, unknown> {
  const v: Record<string, unknown> = {};
  for (const f of config.fields) {
    const x = row?.[f.key];
    if (!row) v[f.key] = blank(f);
    else if (f.type === "bool") v[f.key] = !!x;
    else if (f.type === "multiselect") v[f.key] = Array.isArray(x) ? x : [];
    else if (f.type === "links") v[f.key] = Array.isArray(x) ? (x as Partial<LinkRow>[]).map((l) => ({ title_en: l.title_en ?? "", title_ar: l.title_ar ?? "", url: l.url ?? "" })) : [];
    else if (f.type === "image") v[f.key] = (x as string | null) ?? null;
    else v[f.key] = x == null ? "" : String(x);
  }
  return v;
}

/** One admin list + inline editor for a table (soft delete, optional reorder). Row Level Security still decides who may write. */
export function CrudView({ config, heading }: { config: CrudConfig; heading?: string }) {
  const { t } = useI18n();
  const { user } = useAuth();
  const [rows, setRows] = useState<Row[]>([]);
  const [lk, setLk] = useState<Lookups>({});
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");
  const [editing, setEditing] = useState<Row | "new" | null>(null);
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [errors, setErrors] = useState<Record<string, MessageKey>>({});
  const [formErr, setFormErr] = useState<MessageKey | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);

  const load = useCallback(async () => {
    const sb = getSupabase();
    if (!sb) return setStatus("error");
    try {
      const lookups = config.lookups ?? {};
      const [res, opts] = await Promise.all([
        sb.from(config.table).select(config.select).is("deleted_at", null).order(config.orderBy, { ascending: true }).order("created_at", { ascending: true }).limit(500),
        Promise.all(Object.values(lookups).map((fn) => fn())),
      ]);
      if (res.error) throw res.error;
      const next: Lookups = {};
      Object.keys(lookups).forEach((k, i) => { next[k] = opts[i]; });
      let list = (res.data ?? []) as unknown as Row[];
      const g = config.reorderGroup;
      if (g) list = [...list].sort((a, b) => g(a).localeCompare(g(b)) || Number(a.sort_order ?? 0) - Number(b.sort_order ?? 0));
      setLk(next); setRows(list); setStatus("ok");
    } catch { setStatus("error"); }
  }, [config]);
  useEffect(() => { void load(); }, [load]);

  const open = (row: Row | "new") => { setEditing(row); setValues(initial(config, row === "new" ? null : row)); setErrors({}); setFormErr(null); };
  const set = (k: string, v: unknown) => setValues((x) => ({ ...x, [k]: v }));

  async function save() {
    const sb = getSupabase();
    if (!sb || busy || !editing) return;
    const payload: Record<string, unknown> = {};
    const errs: Record<string, MessageKey> = {};
    for (const f of config.fields) {
      const v = values[f.key];
      if (f.type === "bool") payload[f.key] = !!v;
      else if (f.type === "multiselect") payload[f.key] = v;
      else if (f.type === "image") payload[f.key] = v ?? null;
      else if (f.type === "links") payload[f.key] = (v as LinkRow[]).filter((l) => /^https?:\/\//.test(l.url.trim())).map((l) => ({ title_en: l.title_en.trim(), title_ar: l.title_ar.trim(), url: l.url.trim() }));
      else {
        const s = String(v ?? "").trim();
        if (f.type === "number") payload[f.key] = s === "" || Number.isNaN(Number(s)) ? (f.emptyNull ? null : 0) : Number(s);
        else if (f.type === "youtube") { const id = s ? parseYouTube(s) : null; if (s && !id) errs[f.key] = "admin.badVideo"; payload[f.key] = id; }
        else payload[f.key] = s === "" ? null : s;
        if (f.required && s === "") errs[f.key] = "auth.error.required";
      }
    }
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    const creating = editing === "new";
    if (creating && config.reorderGroup && !payload.sort_order) {
      const g = config.reorderGroup(payload as Row);
      payload.sort_order = rows.filter((r) => config.reorderGroup!(r) === g).length + 1; // new items go to the end of their list
    }
    const res = creating
      ? await sb.from(config.table).insert({ ...payload, ...(config.stampAuthor && user ? { author_id: user.id } : {}) })
      : await sb.from(config.table).update(payload).eq("id", (editing as Row).id);
    setBusy(false);
    if (res.error) return setFormErr(res.error.code === "23505" ? "admin.slugTaken" : "auth.error.generic");
    setEditing(null);
    await load();
  }

  async function remove(id: string) {
    await getSupabase()?.from(config.table).update({ deleted_at: new Date().toISOString() }).eq("id", id);
    setConfirm(null);
    await load();
  }

  async function move(row: Row, dir: -1 | 1) {
    const sb = getSupabase();
    const g = config.reorderGroup;
    if (!sb || !g) return;
    const group = rows.filter((r) => g(r) === g(row));
    const i = group.findIndex((r) => r.id === row.id), j = i + dir;
    if (j < 0 || j >= group.length) return;
    const next = [...group];
    [next[i], next[j]] = [next[j], next[i]];
    await Promise.all(next.map((r, idx) => sb.from(config.table).update({ sort_order: idx + 1 }).eq("id", r.id)));
    await load();
  }

  function renderField(f: Field): ReactNode {
    const label = t(f.label);
    const err = errors[f.key] ? t(errors[f.key]) : null;
    const v = values[f.key];
    switch (f.type) {
      case "textarea":
        return (
          <div key={f.key} className="space-y-2">
            <TextAreaField label={label} dir={f.dir} rows={6} value={String(v ?? "")} onChange={(e) => set(f.key, e.target.value)} error={err} />
            {f.preview && String(v ?? "").trim() && <div className="border-2 border-dashed border-muted p-3"><LessonMarkdown text={String(v)} /></div>}
          </div>
        );
      case "bool":
        return (
          <label key={f.key} className="flex min-h-11 items-center gap-3 font-semibold">
            <input type="checkbox" className="h-5 w-5 accent-orange" checked={!!v} onChange={(e) => set(f.key, e.target.checked)} />{label}
          </label>
        );
      case "select":
        return (
          <SelectField key={f.key} label={label} value={String(v ?? "")} onChange={(e) => set(f.key, e.target.value)} error={err}>
            {!f.optionKeys && <option value="">{t("admin.choose")}</option>}
            {f.optionKeys
              ? f.optionKeys.map((o) => <option key={o.value} value={o.value}>{t(o.label)}</option>)
              : (lk[f.lookup ?? ""] ?? []).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </SelectField>
        );
      case "multiselect": {
        const sel = (v as string[]) ?? [];
        return (
          <fieldset key={f.key} className="space-y-1">
            <legend className="font-semibold">{label}</legend>
            <div className="max-h-48 overflow-y-auto border-2 border-fg p-2">
              {(lk[f.lookup ?? ""] ?? []).map((o) => (
                <label key={o.value} className="flex min-h-11 items-center gap-3">
                  <input type="checkbox" className="h-5 w-5 accent-orange" checked={sel.includes(o.value)}
                    onChange={(e) => set(f.key, e.target.checked ? [...sel, o.value] : sel.filter((x) => x !== o.value))} />{o.label}
                </label>
              ))}
            </div>
          </fieldset>
        );
      }
      case "image": return <ImageField key={f.key} label={label} value={(v as string | null) ?? null} folder={config.table} onChange={(x) => set(f.key, x)} />;
      case "links": return <LinksEditor key={f.key} label={label} value={(v as LinkRow[]) ?? []} onChange={(x) => set(f.key, x)} />;
      default:
        return <TextField key={f.key} label={label} dir={f.dir} hint={f.hint ? t(f.hint) : undefined} inputMode={f.type === "number" ? "numeric" : undefined}
          value={String(v ?? "")} onChange={(e) => set(f.key, e.target.value)} error={err} />;
    }
  }

  if (status === "loading") return <Notice dashed>{t("auth.loading")}</Notice>;
  if (status === "error") return <Notice>{t("lib.error")}</Notice>;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-fg pb-2">
        {heading && <h2 className="text-h3">{heading}</h2>}
        <Button onClick={() => open("new")}>{t("admin.new")}</Button>
      </div>

      {editing && (
        <div className="space-y-4 border-4 border-orange bg-bg p-4">
          {config.fields.map(renderField)}
          {formErr && <Notice>{t(formErr)}</Notice>}
          <div className="flex gap-2">
            <Button onClick={save} aria-busy={busy}>{busy ? t("auth.loading") : t("admin.save")}</Button>
            <Button variant="secondary" onClick={() => setEditing(null)}>{t("profile.cancel")}</Button>
          </div>
        </div>
      )}

      {rows.length === 0 ? <Notice dashed>{t("admin.empty")}</Notice> : (
        <ul className="border-2 border-fg bg-bg">
          {rows.map((r, i) => {
            const g = config.groupLabel?.(r, lk);
            const showG = g !== undefined && (i === 0 || config.groupLabel!(rows[i - 1], lk) !== g);
            return (
              <li key={r.id} className="border-b border-line last:border-b-0">
                {showG && <p className="border-b border-line bg-faint px-3 py-1 text-small font-semibold">{g}</p>}
                <div className="flex flex-wrap items-center gap-2 px-3 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold" dir="auto">{config.title(r, lk)}</p>
                    {config.subtitle && <p className="text-small text-muted" dir="auto">{config.subtitle(r, lk)}</p>}
                    {config.badges && <div className="mt-1 flex flex-wrap gap-1">{config.badges(r).map((b) => <Chip key={b.key} variant={b.solid ? "solid" : "outline"}>{t(b.key)}</Chip>)}</div>}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {config.reorderGroup && (
                      <>
                        <Button variant="secondary" aria-label={t("admin.up")} onClick={() => void move(r, -1)}>↑</Button>
                        <Button variant="secondary" aria-label={t("admin.down")} onClick={() => void move(r, 1)}>↓</Button>
                      </>
                    )}
                    {config.rowActions?.(r, t)}
                    <Button variant="secondary" onClick={() => open(r)}>{t("admin.edit")}</Button>
                    {confirm === r.id
                      ? <Button onClick={() => void remove(r.id)}>{t("admin.confirmDelete")}</Button>
                      : <Button variant="secondary" onClick={() => setConfirm(r.id)}>{t("admin.delete")}</Button>}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
