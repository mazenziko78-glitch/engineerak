"use client";
import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useI18n, type MessageKey } from "@/i18n";
import { authErrorKey, useAuth } from "@/lib/auth";
import { normalizePhone } from "@/lib/phone";
import { getSupabase } from "@/lib/supabase";
import { universities } from "@/lib/universities";
import { Button } from "../ui/Button";
import { Notice, SelectField, TextField } from "../ui/Field";
import { AuthShell } from "./AuthShell";
import { GoogleButton } from "./GoogleButton";

const years = ["prep", "1", "2", "3", "4"] as const;
const yearKey: Record<(typeof years)[number], MessageKey> = {
  prep: "auth.year.prep", "1": "auth.year.1", "2": "auth.year.2", "3": "auth.year.3", "4": "auth.year.4",
};
type Errs = Partial<Record<"full_name" | "email" | "password" | "university" | "faculty" | "year" | "phone" | "code" | "form", MessageKey>>;

export function SignUpView() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const { user, ready } = useAuth();
  const [v, setV] = useState({ full_name: "", email: "", password: "", university: "", faculty: "", year: "", phone: "" });
  const [errors, setErrors] = useState<Errs>({});
  const [busy, setBusy] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [plan, setPlan] = useState<"free" | "premium">("free");
  const [code, setCode] = useState("");
  const [resent, setResent] = useState(false);
  const set = (k: keyof typeof v) => (e: { target: { value: string } }) => setV((p) => ({ ...p, [k]: e.target.value }));

  useEffect(() => { if (ready && user) router.replace("/profile/"); }, [ready, user, router]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const x: Errs = {};
    if (!v.full_name.trim()) x.full_name = "auth.error.required";
    if (!/^\S+@\S+\.\S+$/.test(v.email.trim())) x.email = "auth.error.email";
    if (v.password.length < 8) x.password = "auth.error.short";
    if (!v.university.trim()) x.university = "auth.error.required";
    if (!v.faculty.trim()) x.faculty = "auth.error.required";
    if (!v.year) x.year = "auth.error.required";
    const phone = normalizePhone(v.phone);
    if (!phone) x.phone = "auth.error.phone";
    if (plan === "premium" && !code.trim()) x.code = "auth.error.required";
    setErrors(x);
    if (Object.keys(x).length) return;
    const sb = getSupabase();
    if (!sb) return setErrors({ form: "auth.error.notConfigured" });
    setBusy(true);
    if (plan === "premium") { // check the code first, so a typo doesn't create an account without Premium
      const chk = await sb.rpc("check_activation_code", { p_code: code });
      const st = typeof chk.data === "string" ? chk.data : "invalid";
      if (st !== "ok") { setBusy(false); return setErrors({ code: ({ expired: "plans.err.expired", used: "plans.err.used" } as Record<string, MessageKey>)[st] ?? "plans.err.invalid" }); }
    }
    const { data, error } = await sb.auth.signUp({
      email: v.email.trim(),
      password: v.password,
      options: {
        emailRedirectTo: `${window.location.origin}/profile/`,
        // Copied into the profiles table by the database trigger.
        data: { full_name: v.full_name.trim(), university: v.university.trim(), faculty: v.faculty.trim(), academic_year: v.year, phone: normalizePhone(v.phone), locale, ...(plan === "premium" ? { activation_code: code.trim() } : {}) },
      },
    });
    setBusy(false);
    if (error) return setErrors({ form: authErrorKey(error.message) });
    if (data.session) return router.replace("/profile/"); // email confirmation switched off
    setSentTo(v.email.trim()); // also shown for an already-registered email, so nobody can probe which emails exist
  }

  async function resend() {
    const sb = getSupabase();
    if (!sb || !sentTo) return;
    await sb.auth.resend({ type: "signup", email: sentTo, options: { emailRedirectTo: `${window.location.origin}/profile/` } });
    setResent(true);
  }

  if (sentTo) {
    return (
      <AuthShell title={t("auth.checkEmailTitle")}>
        <Notice>{t("auth.checkEmailText", { email: sentTo })}</Notice>
        <Button variant="secondary" onClick={resend}>{resent ? t("auth.resent") : t("auth.resend")}</Button>
      </AuthShell>
    );
  }

  const err = (k: keyof Errs) => (errors[k] ? t(errors[k] as MessageKey) : null);
  return (
    <AuthShell title={t("auth.signupTitle")}>
      <GoogleButton next="/profile/" onError={(k) => setErrors({ form: k })} />
      <p className="text-center text-muted">{t("auth.or")}</p>
      <form onSubmit={submit} noValidate className="space-y-4">
        <TextField label={t("auth.name")} autoComplete="name" value={v.full_name} onChange={set("full_name")} error={err("full_name")} />
        <TextField label={t("auth.email")} type="email" dir="ltr" autoComplete="email" value={v.email} onChange={set("email")} error={err("email")} />
        <TextField label={t("auth.password")} type="password" dir="ltr" autoComplete="new-password" hint={t("auth.passwordHint")} value={v.password} onChange={set("password")} error={err("password")} />
        {/* Searchable list: type to filter, or type your own university. */}
        <TextField label={t("auth.university")} hint={t("auth.universityHint")} list="universities" autoComplete="off" value={v.university} onChange={set("university")} error={err("university")} />
        <datalist id="universities">{universities.map((u) => <option key={u} value={u} />)}</datalist>
        <TextField label={t("auth.faculty")} value={v.faculty} onChange={set("faculty")} error={err("faculty")} />
        <SelectField label={t("auth.year")} value={v.year} onChange={set("year")} error={err("year")}>
          <option value="">{t("auth.yearPick")}</option>
          {years.map((y) => <option key={y} value={y}>{t(yearKey[y])}</option>)}
        </SelectField>
        <TextField label={t("auth.phone")} hint={t("auth.phoneHint")} type="tel" dir="ltr" autoComplete="tel" inputMode="tel" value={v.phone} onChange={set("phone")} error={err("phone")} />
        <fieldset className="space-y-2">
          <legend className="font-semibold">{t("plans.signupChoose")}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {(["free", "premium"] as const).map((pl) => (
              <label key={pl} className={`flex min-h-11 cursor-pointer items-center gap-3 bg-bg p-3 ${plan === pl ? "border-4 border-orange" : "border-2 border-fg"}`}>
                <input type="radio" name="plan" className="h-5 w-5 accent-orange" checked={plan === pl} onChange={() => { setPlan(pl); setErrors((x) => ({ ...x, code: undefined })); }} />
                <span>{t(pl === "free" ? "plans.signupFree" : "plans.signupPremium")}</span>
              </label>
            ))}
          </div>
          {plan === "premium" && (
            <TextField label={t("plans.codeLabel")} hint={t("plans.codeHint")} dir="ltr" autoCapitalize="characters" autoComplete="off" spellCheck={false}
              value={code} onChange={(e) => { setCode(e.target.value); setErrors((x) => ({ ...x, code: undefined })); }} error={err("code")} />
          )}
        </fieldset>
        {errors.form && <Notice>{t(errors.form)}</Notice>}
        <Button type="submit" className="w-full" aria-busy={busy}>{busy ? t("auth.loading") : t("auth.submitSignup")}</Button>
      </form>
      <p className="text-center">{t("auth.haveAccount")} <Link href="/signin/" className="text-link underline underline-offset-4">{t("auth.signin")}</Link></p>
    </AuthShell>
  );
}
