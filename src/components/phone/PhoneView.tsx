"use client";
import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { useI18n, type MessageKey } from "@/i18n";
import { useAuth } from "@/lib/auth";
import { readNext } from "@/lib/access";
import { normalizePhone } from "@/lib/phone";
import { getSupabase } from "@/lib/supabase";
import { RequireAuth } from "../auth/RequireAuth";
import { Button } from "../ui/Button";
import { Notice, TextField } from "../ui/Field";

function Form() {
  const { t } = useI18n();
  const router = useRouter();
  const { user, profile, refreshProfile } = useAuth();
  const [phone, setPhone] = useState("");
  const [err, setErr] = useState<MessageKey | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (profile?.phone) setPhone(profile.phone); }, [profile]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const sb = getSupabase();
    if (!sb || !user || busy) return;
    const n = normalizePhone(phone);
    if (!n) return setErr("auth.error.phone");
    setErr(null); setBusy(true);
    const { error } = await sb.from("profiles").update({ phone: n }).eq("id", user.id);
    if (error) { setBusy(false); return setErr("auth.error.generic"); }
    await refreshProfile();
    router.replace(readNext());
  }

  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <h1 className="mb-5 border-b-2 border-fg pb-3 text-h2">{t("phone.title")}</h1>
      <form onSubmit={submit} noValidate className="space-y-4 border-2 border-fg bg-bg p-5">
        <p className="text-muted">{t("phone.text")}</p>
        <TextField label={t("auth.phone")} hint={t("auth.phoneHint")} type="tel" dir="ltr" inputMode="tel" autoComplete="tel" autoFocus
          value={phone} onChange={(e) => { setErr(null); setPhone(e.target.value); }} error={err === "auth.error.phone" ? t(err) : null} />
        {err && err !== "auth.error.phone" && <Notice>{t(err)}</Notice>}
        <Button type="submit" className="w-full" aria-busy={busy}>{busy ? t("auth.loading") : t("phone.save")}</Button>
        <Button variant="secondary" className="w-full" onClick={async () => { await getSupabase()?.auth.signOut(); router.replace("/"); }}>{t("profile.signout")}</Button>
      </form>
    </div>
  );
}

/** /phone/ : shown to signed-in people who have no phone number yet. */
export function PhoneView() {
  return <RequireAuth><Form /></RequireAuth>;
}
