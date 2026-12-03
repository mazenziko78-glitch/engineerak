"use client";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useI18n, type MessageKey } from "@/i18n";
import type { PageSlug } from "@/lib/contact";
import { getSupabase } from "@/lib/supabase";
import { Button } from "../ui/Button";
import { Notice, TextAreaField, TextField } from "../ui/Field";

const LessonMarkdown = dynamic(() => import("../ui/LessonMarkdown").then((m) => m.LessonMarkdown), { ssr: false });
const SLUGS: { slug: PageSlug; label: MessageKey }[] = [
  { slug: "about", label: "footer.about" }, { slug: "terms", label: "footer.terms" }, { slug: "privacy", label: "footer.privacy" }, { slug: "contact", label: "footer.contact" },
];
type Bodies = Record<PageSlug, { en: string; ar: string }>;
const EMPTY: Bodies = { about: { en: "", ar: "" }, terms: { en: "", ar: "" }, privacy: { en: "", ar: "" }, contact: { en: "", ar: "" } };

/** Admin > Pages and contact: contact email, social links, and the text of About / Terms / Privacy / Contact. */
export function PagesAdmin() {
  const { t } = useI18n();
  const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");
  const [c, setC] = useState({ contact_email: "", social_handle: "", social_instagram: "", social_facebook: "", social_tiktok: "" });
  const [cErr, setCErr] = useState<Partial<Record<keyof typeof c, MessageKey>>>({});
  const [cMsg, setCMsg] = useState<"saved" | "error" | null>(null);
  const [bodies, setBodies] = useState<Bodies>(EMPTY);
  const [slug, setSlug] = useState<PageSlug>("about");
  const [pMsg, setPMsg] = useState<"saved" | "error" | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const sb = getSupabase();
    if (!sb) { setStatus("error"); return; }
    void (async () => {
      const [s, p] = await Promise.all([
        sb.from("site_settings").select("contact_email,social_handle,social_instagram,social_facebook,social_tiktok").eq("id", 1).maybeSingle(),
        sb.from("site_pages").select("slug,body_en,body_ar"),
      ]);
      if (s.error || p.error || !s.data) return setStatus("error");
      const d = s.data as Record<string, string | null>;
      setC({ contact_email: d.contact_email ?? "", social_handle: d.social_handle ?? "", social_instagram: d.social_instagram ?? "", social_facebook: d.social_facebook ?? "", social_tiktok: d.social_tiktok ?? "" });
      const next: Bodies = { ...EMPTY };
      ((p.data ?? []) as { slug: PageSlug; body_en: string | null; body_ar: string | null }[]).forEach((r) => { next[r.slug] = { en: r.body_en ?? "", ar: r.body_ar ?? "" }; });
      setBodies(next); setStatus("ok");
    })();
  }, []);

  async function saveContact() {
    const sb = getSupabase();
    if (!sb || busy) return;
    const errs: typeof cErr = {};
    if (c.contact_email.trim() && !/^\S+@\S+\.\S+$/.test(c.contact_email.trim())) errs.contact_email = "admin.pages.badEmail";
    (["social_instagram", "social_facebook", "social_tiktok"] as const).forEach((k) => { if (c[k].trim() && !/^https?:\/\//.test(c[k].trim())) errs[k] = "admin.pages.badUrl"; });
    setCErr(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    const v = (s: string) => s.trim() || null;
    const { error } = await sb.from("site_settings").update({
      contact_email: v(c.contact_email), social_handle: v(c.social_handle), social_instagram: v(c.social_instagram), social_facebook: v(c.social_facebook), social_tiktok: v(c.social_tiktok),
    }).eq("id", 1);
    setBusy(false);
    setCMsg(error ? "error" : "saved");
  }

  async function savePage() {
    const sb = getSupabase();
    if (!sb || busy) return;
    setBusy(true);
    const b = bodies[slug];
    const { error } = await sb.from("site_pages").upsert({ slug, body_en: b.en.trim() || null, body_ar: b.ar.trim() || null }, { onConflict: "slug" });
    setBusy(false);
    setPMsg(error ? "error" : "saved");
  }

  if (status === "loading") return <Notice dashed>{t("auth.loading")}</Notice>;
  if (status === "error") return <Notice>{t("admin.pages.error")}</Notice>;

  const box = "space-y-4 border-2 border-fg bg-bg p-4 md:p-5";
  const h = "border-b-2 border-fg pb-2 text-h3";
  const setC1 = (k: keyof typeof c) => (e: { target: { value: string } }) => { setCMsg(null); setC((x) => ({ ...x, [k]: e.target.value })); };
  const err = (k: keyof typeof c) => (cErr[k] ? t(cErr[k] as MessageKey) : null);
  const setBody = (lang: "en" | "ar", v: string) => { setPMsg(null); setBodies((x) => ({ ...x, [slug]: { ...x[slug], [lang]: v } })); };

  return (
    <div className="max-w-4xl space-y-6">
      <section className={box}>
        <h2 className={h}>{t("admin.pages.contact")}</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <TextField label={t("admin.pages.email")} type="email" dir="ltr" value={c.contact_email} onChange={setC1("contact_email")} error={err("contact_email")} />
          <TextField label={t("admin.pages.handle")} dir="ltr" placeholder="@engineerak" value={c.social_handle} onChange={setC1("social_handle")} />
          <TextField label={t("admin.pages.instagram")} dir="ltr" hint={t("admin.pages.urlHint")} value={c.social_instagram} onChange={setC1("social_instagram")} error={err("social_instagram")} />
          <TextField label={t("admin.pages.facebook")} dir="ltr" hint={t("admin.pages.urlHint")} value={c.social_facebook} onChange={setC1("social_facebook")} error={err("social_facebook")} />
          <TextField label={t("admin.pages.tiktok")} dir="ltr" hint={t("admin.pages.urlHint")} value={c.social_tiktok} onChange={setC1("social_tiktok")} error={err("social_tiktok")} />
        </div>
        {cMsg === "saved" && <Notice>{t("profile.saved")}</Notice>}
        {cMsg === "error" && <Notice>{t("auth.error.generic")}</Notice>}
        <Button onClick={saveContact} aria-busy={busy}>{t("admin.save")}</Button>
      </section>

      <section className={box}>
        <h2 className={h}>{t("admin.pages.edit")}</h2>
        <div className="flex flex-wrap gap-2" role="group" aria-label={t("admin.pages.edit")}>
          {SLUGS.map((s) => (
            <button key={s.slug} type="button" aria-pressed={slug === s.slug} onClick={() => { setSlug(s.slug); setPMsg(null); }}
              className={`inline-flex min-h-11 items-center border-2 border-fg px-4 font-semibold ${slug === s.slug ? "bg-fg text-bg" : "bg-bg"}`}>{t(s.label)}</button>
          ))}
        </div>
        <p className="text-small text-muted" dir="auto">{t("admin.pages.help")}</p>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-2">
            <TextAreaField label={t("admin.pages.bodyEn")} dir="ltr" rows={12} value={bodies[slug].en} onChange={(e) => setBody("en", e.target.value)} />
            {bodies[slug].en.trim() && <div className="border-2 border-dashed border-muted p-3"><LessonMarkdown text={bodies[slug].en} /></div>}
          </div>
          <div className="space-y-2">
            <TextAreaField label={t("admin.pages.bodyAr")} dir="rtl" rows={12} value={bodies[slug].ar} onChange={(e) => setBody("ar", e.target.value)} />
            {bodies[slug].ar.trim() && <div className="border-2 border-dashed border-muted p-3" dir="rtl"><LessonMarkdown text={bodies[slug].ar} /></div>}
          </div>
        </div>
        {pMsg === "saved" && <Notice>{t("profile.saved")}</Notice>}
        {pMsg === "error" && <Notice>{t("auth.error.generic")}</Notice>}
        <Button onClick={savePage} aria-busy={busy}>{t("admin.save")}</Button>
      </section>
    </div>
  );
}
