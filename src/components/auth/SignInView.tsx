"use client";
import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useI18n, type MessageKey } from "@/i18n";
import { authErrorKey, useAuth } from "@/lib/auth";
import { readNext } from "@/lib/access";
import { getSupabase } from "@/lib/supabase";
import { Button } from "../ui/Button";
import { TextField, Notice } from "../ui/Field";
import { AuthShell } from "./AuthShell";
import { GoogleButton } from "./GoogleButton";

export function SignInView() {
  const { t } = useI18n();
  const router = useRouter();
  const { user, ready } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: MessageKey; password?: MessageKey; form?: MessageKey }>({});
  const [busy, setBusy] = useState(false);
  const [resent, setResent] = useState(false);

  // Already signed in (or just came back from Google): go where the visitor was heading.
  useEffect(() => { if (ready && user) router.replace(readNext()); }, [ready, user, router]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    const next: typeof errors = {};
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) next.email = "auth.error.email";
    if (!password) next.password = "auth.error.required";
    setErrors(next);
    if (next.email || next.password) return;
    const sb = getSupabase();
    if (!sb) return setErrors({ form: "auth.error.notConfigured" });
    setBusy(true);
    const { error } = await sb.auth.signInWithPassword({ email: email.trim(), password });
    setBusy(false);
    if (error) return setErrors({ form: authErrorKey(error.message) });
    router.replace(readNext());
  }

  async function resend() {
    const sb = getSupabase();
    if (!sb) return;
    await sb.auth.resend({ type: "signup", email: email.trim() });
    setResent(true);
  }

  return (
    <AuthShell title={t("auth.signinTitle")}>
      <form onSubmit={submit} noValidate className="space-y-4">
        <TextField label={t("auth.email")} type="email" dir="ltr" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email && t(errors.email)} />
        <TextField label={t("auth.password")} type="password" dir="ltr" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password && t(errors.password)} />
        {errors.form && <Notice>{t(errors.form)}</Notice>}
        {errors.form === "auth.error.unconfirmed" && (
          <Button variant="secondary" onClick={resend}>{resent ? t("auth.resent") : t("auth.resend")}</Button>
        )}
        <Button type="submit" className="w-full" aria-busy={busy}>{busy ? t("auth.loading") : t("auth.signin")}</Button>
      </form>
      <p className="text-center"><Link href="/forgot-password/" className="text-link underline underline-offset-4">{t("auth.forgot")}</Link></p>
      <p className="text-center text-muted">{t("auth.or")}</p>
      <GoogleButton next={typeof window === "undefined" ? "/profile/" : readNext()} onError={(k) => setErrors({ form: k })} />
      <p className="text-center">{t("auth.noAccount")} <Link href="/signup/" className="text-link underline underline-offset-4">{t("auth.signup")}</Link></p>
    </AuthShell>
  );
}
