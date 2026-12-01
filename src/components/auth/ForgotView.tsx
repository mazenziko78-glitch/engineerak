"use client";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useI18n, type MessageKey } from "@/i18n";
import { getSupabase } from "@/lib/supabase";
import { Button } from "../ui/Button";
import { Notice, TextField } from "../ui/Field";
import { AuthShell } from "./AuthShell";

export function ForgotView() {
  const { t } = useI18n();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<MessageKey | null>(null);
  const [sent, setSent] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) return setError("auth.error.email");
    const sb = getSupabase();
    if (!sb) return setError("auth.error.notConfigured");
    setError(null);
    await sb.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/reset-password/` });
    setSent(true); // same message whether or not the email has an account
  }

  return (
    <AuthShell title={t("auth.forgotTitle")}>
      {sent ? <Notice>{t("auth.resetSent")}</Notice> : (
        <form onSubmit={submit} noValidate className="space-y-4">
          <p className="text-muted">{t("auth.forgotText")}</p>
          <TextField label={t("auth.email")} type="email" dir="ltr" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={error && t(error)} />
          <Button type="submit" className="w-full">{t("auth.sendReset")}</Button>
        </form>
      )}
      <p className="text-center"><Link href="/signin/" className="text-link underline underline-offset-4">{t("auth.signin")}</Link></p>
    </AuthShell>
  );
}
