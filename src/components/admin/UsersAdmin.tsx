"use client";
import { useCallback, useEffect, useState } from "react";
import { useI18n, type MessageKey } from "@/i18n";
import { useAuth } from "@/lib/auth";
import { getSupabase } from "@/lib/supabase";
import { Button } from "../ui/Button";
import { Chip } from "../ui/Chip";
import { Notice, SelectField, TextField } from "../ui/Field";

interface U { id: string; full_name: string; phone: string | null; university: string | null; faculty: string | null; academic_year: string | null; role: "student" | "teacher" | "admin"; plan: "free" | "premium"; plan_until: string | null; is_disabled: boolean; created_at: string }
const ROLES = ["student", "teacher", "admin"] as const;
const PLANS = ["free", "premium"] as const;
const PAGE = 20;
const clean = (s: string) => s.replace(/[%,()*\\]/g, " ").trim();

function Stats({ id }: { id: string }) {
  const { t } = useI18n();
  const [s, setS] = useState<{ drawings: number; lessons: number; sheets: number; attempts: number } | null>(null);
  useEffect(() => {
    const sb = getSupabase();
    if (!sb) return;
    void (async () => {
      const p = await sb.from("progress").select("item_type,status").eq("user_id", id);
      const a = await sb.from("attempts").select("id", { count: "exact", head: true }).eq("user_id", id);
      const rows = (p.data ?? []) as { item_type: string; status: string }[];
      const done = (type: string) => rows.filter((r) => r.item_type === type && r.status === "completed").length;
      setS({ drawings: done("drawing"), lessons: done("lesson"), sheets: done("sheet"), attempts: a.count ?? 0 });
    })();
  }, [id]);
  if (!s) return <p className="text-muted">{t("auth.loading")}</p>;
  return (
    <ul className="grid gap-1 text-small sm:grid-cols-2">
      <li>{t("admin.users.drawingsDone", { n: s.drawings })}</li><li>{t("admin.users.lessonsDone", { n: s.lessons })}</li>
      <li>{t("admin.users.sheets", { n: s.sheets })}</li><li>{t("admin.users.attempts", { n: s.attempts })}</li>
    </ul>
  );
}

/** Users: search, view progress, change role / plan, disable. Only admins can write profiles (RLS + trigger). */
export function UsersAdmin() {
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  const [rows, setRows] = useState<U[]>([]);
  const [page, setPage] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");
  const [open, setOpen] = useState<string | null>(null);
  const [err, setErr] = useState<MessageKey | null>(null);

  useEffect(() => { const h = setTimeout(() => setTerm(q), 300); return () => clearTimeout(h); }, [q]);

  const load = useCallback(async (pg: number, search: string) => {
    const sb = getSupabase();
    if (!sb) return setStatus("error");
    let query = sb.from("profiles").select("id,full_name,phone,university,faculty,academic_year,role,plan,plan_until,is_disabled,created_at");
    const s = clean(search);
    if (s) query = query.or(`full_name.ilike.%${s}%,university.ilike.%${s}%,phone.ilike.%${s}%`);
    const from = pg * PAGE;
    const { data, error } = await query.order("created_at", { ascending: false }).range(from, from + PAGE);
    if (error) return setStatus("error");
    const all = (data ?? []) as U[];
    setRows((prev) => (pg === 0 ? all.slice(0, PAGE) : [...prev, ...all.slice(0, PAGE)]));
    setHasMore(all.length > PAGE); setPage(pg); setStatus("ok");
  }, []);
  useEffect(() => { setStatus("loading"); void load(0, term); }, [load, term]);

  async function patch(u: U, v: Partial<Pick<U, "role" | "plan" | "is_disabled">>) {
    setErr(null);
    const change = v.plan !== undefined ? { ...v, plan_until: null } : v; // setting a plan by hand means no end date
    const { error } = await getSupabase()!.from("profiles").update(change).eq("id", u.id);
    if (error) return setErr("auth.error.generic");
    setRows((r) => r.map((x) => (x.id === u.id ? { ...x, ...change } : x)));
  }

  return (
    <div className="space-y-4">
      <TextField label={t("admin.users.search")} type="search" value={q} onChange={(e) => setQ(e.target.value)} />
      {err && <Notice>{t(err)}</Notice>}
      {status === "loading" && <Notice dashed>{t("auth.loading")}</Notice>}
      {status === "error" && <Notice>{t("lib.error")}</Notice>}
      {status === "ok" && (rows.length === 0 ? <Notice dashed>{t("admin.empty")}</Notice> : (
        <ul className="border-2 border-fg bg-bg">
          {rows.map((u) => {
            const me = u.id === user?.id;
            return (
              <li key={u.id} className="space-y-3 border-b border-line p-3 last:border-b-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="font-bold" dir="auto">{u.full_name || "—"}</p>
                  {me && <Chip variant="solid">{t("admin.users.you")}</Chip>}
                  {u.is_disabled && <Chip>{t("admin.users.disabled")}</Chip>}
                  {u.plan === "premium" && u.plan_until && <Chip>{t("admin.users.premiumUntil", { date: new Date(u.plan_until).toLocaleDateString(locale === "ar" ? "ar-EG" : "en-GB") })}</Chip>}
                </div>
                <p className="text-small text-muted" dir="auto">{[u.phone, u.university, u.faculty, u.academic_year].filter(Boolean).join(" · ")} · {new Date(u.created_at).toLocaleDateString(locale === "ar" ? "ar-EG" : "en-GB")}</p>
                <div className="grid gap-3 sm:grid-cols-3">
                  <SelectField label={t("admin.users.role")} value={u.role} disabled={me} onChange={(e) => void patch(u, { role: e.target.value as U["role"] })}>
                    {ROLES.map((r) => <option key={r} value={r}>{t(`admin.role.${r}` as MessageKey)}</option>)}
                  </SelectField>
                  <SelectField label={t("admin.users.plan")} value={u.plan} onChange={(e) => void patch(u, { plan: e.target.value as U["plan"] })}>
                    {PLANS.map((p) => <option key={p} value={p}>{t(`admin.plan.${p}` as MessageKey)}</option>)}
                  </SelectField>
                  <div className="flex items-end">
                    <Button variant="secondary" disabled={me} onClick={() => void patch(u, { is_disabled: !u.is_disabled })}>{u.is_disabled ? t("admin.users.enable") : t("admin.users.disable")}</Button>
                  </div>
                </div>
                <Button variant="secondary" aria-expanded={open === u.id} onClick={() => setOpen(open === u.id ? null : u.id)}>{t("admin.users.progress")}</Button>
                {open === u.id && <Stats id={u.id} />}
              </li>
            );
          })}
        </ul>
      ))}
      {status === "ok" && hasMore && <Button variant="secondary" onClick={() => void load(page + 1, term)}>{t("lib.loadMore")}</Button>}
    </div>
  );
}
