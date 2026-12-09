"use client";
import { type ReactNode, useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useI18n, type Locale, type MessageKey } from "@/i18n";
import { useAuth } from "@/lib/auth";
import { normalizePhone } from "@/lib/phone";
import { isPremium } from "@/lib/plan";
import { getSupabase } from "@/lib/supabase";
import { universities } from "@/lib/universities";
import { RequireAuth } from "../auth/RequireAuth";
import { Button, ButtonLink } from "../ui/Button";
import { Chip } from "../ui/Chip";
import { Notice, SelectField, TextField } from "../ui/Field";

const years = ["prep", "1", "2", "3", "4"] as const;
const yearKey: Record<(typeof years)[number], MessageKey> = {
  prep: "auth.year.prep", "1": "auth.year.1", "2": "auth.year.2", "3": "auth.year.3", "4": "auth.year.4",
};

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-4 border-2 border-fg bg-bg p-5">
      <h2 className="border-b-2 border-fg pb-2 text-h3">{title}</h2>
      {children}
    </section>
  );
}

function ProfileForm() {
  const { t, locale, setLocale } = useI18n();
  const router = useRouter();
  const { user, profile, refreshProfile } = useAuth();
  const sb = getSupabase();
  const [v, setV] = useState({ full_name: "", university: "", faculty: "", year: "", phone: "" });
  const [msg, setMsg] = useState<MessageKey | null>(null);
  const [pw, setPw] = useState("");
  const [pwMsg, setPwMsg] = useState<MessageKey | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((p) => ({ ...p, [k]: e.target.value }));

  useEffect(() => {
    if (profile) setV({ full_name: profile.full_name, university: profile.university ?? "", faculty: profile.faculty ?? "", year: profile.academic_year ?? "", phone: profile.phone ?? "" });
  }, [profile]);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!sb || !user) return;
    const phone = normalizePhone(v.phone);
    if (!phone) return setMsg("auth.error.phone");
    const { error } = await sb.from("profiles").update({
      full_name: v.full_name.trim(), university: v.university.trim() || null, faculty: v.faculty.trim() || null,
      academic_year: v.year || null, phone,
    }).eq("id", user.id);
    setMsg(error ? "auth.error.generic" : "profile.saved");
    if (!error) await refreshProfile();
  }

  async function chooseLanguage(l: Locale) {
    setLocale(l);
    if (sb && user) { await sb.from("profiles").update({ locale: l }).eq("id", user.id); await refreshProfile(); }
  }

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    if (pw.length < 8) return setPwMsg("auth.error.short");
    const { error } = await sb!.auth.updateUser({ password: pw });
    setPwMsg(error ? "auth.error.generic" : "auth.passwordSaved");
    if (!error) setPw("");
  }

  async function signOut(scope: "local" | "global") {
    await sb?.auth.signOut({ scope });
    router.replace("/");
  }

  async function deleteAccount() {
    if (!sb) return;
    const { error } = await sb.rpc("delete_my_account");
    if (error) return setMsg("auth.error.generic");
    await sb.auth.signOut({ scope: "local" });
    router.replace("/");
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-10">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-fg pb-3">
        <h1 className="text-h2">{t("profile.title")}</h1>
        <div className="flex flex-wrap items-center gap-2">
          {profile && profile.role !== "student" && <Chip variant="solid">{profile.role}</Chip>}
          {profile?.role === "admin" && <ButtonLink href="/admin/" variant="secondary">Admin</ButtonLink>}
          <ButtonLink href="/dashboard/" variant="secondary">{t("dash.title")}</ButtonLink>
        </div>
      </div>

      <Section title={t("profile.title")}>
        <form onSubmit={save} noValidate className="space-y-4">
          <TextField label={t("auth.name")} value={v.full_name} onChange={set("full_name")} />
          <TextField label={t("auth.email")} dir="ltr" value={user?.email ?? ""} readOnly />
          <TextField label={t("auth.university")} list="universities" autoComplete="off" value={v.university} onChange={set("university")} />
          <datalist id="universities">{universities.map((u) => <option key={u} value={u} />)}</datalist>
          <TextField label={t("auth.faculty")} value={v.faculty} onChange={set("faculty")} />
          <SelectField label={t("auth.year")} value={v.year} onChange={set("year")}>
            <option value="">{t("auth.yearPick")}</option>
            {years.map((y) => <option key={y} value={y}>{t(yearKey[y])}</option>)}
          </SelectField>
          <TextField label={t("auth.phone")} hint={t("auth.phoneHint")} type="tel" dir="ltr" inputMode="tel" value={v.phone} onChange={set("phone")} />
          {msg && <Notice>{t(msg)}</Notice>}
          <Button type="submit">{t("profile.save")}</Button>
        </form>
      </Section>

      <Section title={t("plans.current")}>
        <div className="flex flex-wrap items-center gap-3">
          <Chip variant={isPremium(profile) ? "solid" : "outline"}>{isPremium(profile) ? t("plans.premium") : t("plans.free")}</Chip>
          {isPremium(profile) && profile?.plan_until && <span className="text-muted">{t("plans.until", { date: new Date(profile.plan_until).toLocaleDateString(locale === "ar" ? "ar-EG" : "en-GB") })}</span>}
          <ButtonLink href="/plans/" variant="secondary">{t("plans.title")}</ButtonLink>
        </div>
      </Section>

      <Section title={t("profile.language")}>
        <div className="flex gap-3">
          <Button variant={locale === "en" ? "primary" : "secondary"} aria-pressed={locale === "en"} onClick={() => chooseLanguage("en")}>English</Button>
          <Button variant={locale === "ar" ? "primary" : "secondary"} aria-pressed={locale === "ar"} onClick={() => chooseLanguage("ar")}>العربية</Button>
        </div>
      </Section>

      <Section title={t("profile.changePassword")}>
        <form onSubmit={changePassword} noValidate className="space-y-4">
          <TextField label={t("auth.newPassword")} type="password" dir="ltr" autoComplete="new-password" hint={t("auth.passwordHint")} value={pw} onChange={(e) => setPw(e.target.value)} />
          {pwMsg && <Notice>{t(pwMsg)}</Notice>}
          <Button type="submit" variant="secondary">{t("auth.savePassword")}</Button>
        </form>
      </Section>

      <Section title={t("profile.signout")}>
        <div className="flex flex-wrap gap-3">
          <Button variant="secondary" onClick={() => signOut("local")}>{t("profile.signout")}</Button>
          <Button variant="secondary" onClick={() => signOut("global")}>{t("profile.signoutAll")}</Button>
        </div>
      </Section>

      <Section title={t("profile.delete")}>
        <p className="text-muted">{t("profile.deleteText")}</p>
        {confirmDelete ? (
          <div className="flex flex-wrap gap-3">
            <Button onClick={deleteAccount}>{t("profile.deleteConfirm")}</Button>
            <Button variant="secondary" onClick={() => setConfirmDelete(false)}>{t("profile.cancel")}</Button>
          </div>
        ) : (
          <Button variant="secondary" onClick={() => setConfirmDelete(true)}>{t("profile.delete")}</Button>
        )}
      </Section>
    </div>
  );
}

export function ProfileView() {
  return <RequireAuth><ProfileForm /></RequireAuth>;
}
