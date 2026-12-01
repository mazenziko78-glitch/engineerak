"use client";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useI18n } from "@/i18n";
import { useAuth } from "@/lib/auth";
import { diffKey, typeKey } from "@/lib/drawings";
import { getSupabase } from "@/lib/supabase";
import { Button, ButtonLink } from "../ui/Button";
import { Chip } from "../ui/Chip";
import { Notice } from "../ui/Field";

interface Item { id: string; slug: string; title_en: string; type: string; difficulty: string; step_count: number; is_published: boolean; is_premium: boolean }

/** Drawings list: edit, duplicate, publish / unpublish, premium, soft delete. */
export function DrawingsAdmin() {
  const { t } = useI18n();
  const { user } = useAuth();
  const [rows, setRows] = useState<Item[]>([]);
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");
  const [confirm, setConfirm] = useState<string | null>(null);

  const load = useCallback(async () => {
    const sb = getSupabase();
    if (!sb) return setStatus("error");
    const { data, error } = await sb.from("drawings").select("id,slug,title_en,type,difficulty,step_count,is_published,is_premium").is("deleted_at", null).order("created_at", { ascending: false }).limit(500);
    if (error) return setStatus("error");
    setRows((data ?? []) as Item[]); setStatus("ok");
  }, []);
  useEffect(() => { void load(); }, [load]);

  const patch = async (id: string, v: Partial<Item> | { deleted_at: string }) => { await getSupabase()?.from("drawings").update(v).eq("id", id); setConfirm(null); await load(); };

  async function duplicate(id: string) {
    const sb = getSupabase();
    if (!sb || !user) return;
    const { data } = await sb.from("drawings").select("slug,title_en,title_ar,type,difficulty,subject_id,sheet_code,university,data").eq("id", id).maybeSingle();
    if (!data) return;
    const d = data as Record<string, unknown>;
    await sb.from("drawings").insert({ ...d, slug: `${d.slug}-copy-${Date.now().toString(36).slice(-4)}`, title_en: `${d.title_en} (copy)`, is_published: false, is_premium: false, author_id: user.id });
    await load();
  }

  if (status === "loading") return <Notice dashed>{t("auth.loading")}</Notice>;
  if (status === "error") return <Notice>{t("lib.error")}</Notice>;
  return (
    <section className="space-y-4">
      <div className="flex justify-end"><ButtonLink href="/admin/drawings/edit/?id=new">{t("admin.dr.new")}</ButtonLink></div>
      {rows.length === 0 ? <Notice dashed>{t("admin.empty")}</Notice> : (
        <ul className="border-2 border-fg bg-bg">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2 last:border-b-0">
              <div className="min-w-0 flex-1">
                <Link href={`/admin/drawings/edit/?id=${r.id}`} className="font-semibold text-link underline underline-offset-4">{r.title_en}</Link>
                <p className="text-small text-muted" dir="ltr">{r.slug} · {t("lib.steps", { n: r.step_count })} · {typeKey[r.type] ? t(typeKey[r.type]) : r.type} · {diffKey[r.difficulty] ? t(diffKey[r.difficulty]) : r.difficulty}</p>
                <div className="mt-1 flex flex-wrap gap-1">
                  <Chip variant={r.is_published ? "solid" : "outline"}>{r.is_published ? t("admin.published") : t("admin.draft")}</Chip>
                  {r.is_premium && <Chip>{t("admin.premium")}</Chip>}
                </div>
              </div>
              <div className="flex flex-wrap gap-1">
                <Button variant="secondary" onClick={() => void patch(r.id, { is_published: !r.is_published })}>{r.is_published ? t("admin.draft") : t("admin.published")}</Button>
                <Button variant="secondary" aria-pressed={r.is_premium} onClick={() => void patch(r.id, { is_premium: !r.is_premium })}>{t("admin.premium")}</Button>
                <Button variant="secondary" onClick={() => void duplicate(r.id)}>{t("admin.dr.duplicate")}</Button>
                {confirm === r.id ? <Button onClick={() => void patch(r.id, { deleted_at: new Date().toISOString() })}>{t("admin.confirmDelete")}</Button>
                  : <Button variant="secondary" onClick={() => setConfirm(r.id)}>{t("admin.delete")}</Button>}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
