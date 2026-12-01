"use client";
import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useI18n, type MessageKey } from "@/i18n";
import { authErrorKey, useAuth } from "@/lib/auth";
import { getSupabase } from "@/lib/supabase";
import { Button, ButtonLink } from "../ui/Button";
import { Notice, TextField } from "../ui/Field";
import { AuthShell } from "./AuthShell";

/** Opened from the reset email: the link signs the visitor in temporarily so they can set a new password. */
export function ResetView() {
  const { t } = useI18n();
  const { ready, session } = useAuth();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<MessageKey | null>(null);
  const [done, setDone] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (password.length < 8) return setError("auth.error.short");
    const sb = getSupabase();
    if (!sb) return setError("auth.error.notConfigured");
    const { error: err } = await sb.auth.updateUser({ password });
    if (err) return setError(authErrorKey(err.message));
    setError(null);
    setDone(true);
  }

  if (!ready) return <AuthShell title={t("auth.resetTitle")}><Notice dashed>{t("auth.loading")}</Notice></AuthShell>;
  if (!session) {
    return (
      <AuthShell title={t("auth.resetTitle")}>
        <Notice>{t("auth.linkExpired")}</Notice>
        <p><Link href="/forgot-password/" className="text-link underline underline-offset-4">{t("auth.forgotTitle")}</Link></p>
      </AuthShell>
    );
  }
  return (
    <AuthShell title={t("auth.resetTitle")}>
      {done ? (
        <>
          <Notice>{t("auth.passwordSaved")}</Notice>
          <ButtonLink href="/profile/">{t("nav.profile")}</ButtonLink>
        </>
      ) : (
        <form onSubmit={submit} noValidate className="space-y-4">
          <TextField label={t("auth.newPassword")} type="password" dir="ltr" autoComplete="new-password" hint={t("auth.passwordHint")} value={password} onChange={(e) => setPassword(e.target.value)} error={error && t(error)} />
          <Button type="submit" className="w-full">{t("auth.savePassword")}</Button>
        </form>
      )}
    </AuthShell>
  );
}
