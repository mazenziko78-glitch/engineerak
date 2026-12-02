"use client";
import { useState } from "react";
import Link from "next/link";
import { useI18n, type MessageKey } from "@/i18n";
import { useAuth } from "@/lib/auth";
import { isPremium } from "@/lib/plan";
import { getSupabase } from "@/lib/supabase";
import { Button } from "../ui/Button";
import { Chip } from "../ui/Chip";
import { Notice, TextField } from "../ui/Field";

const ERR: Record<string, MessageKey> = { invalid: "plans.err.invalid", expired: "plans.err.expired", used: "plans.err.used", already: "plans.err.already" };

/** /plans/ : the two plans, your current plan, and the place to type an activation code. */
export function PlansView() {
  const { t, locale } = useI18n();
  const { user, profile, refreshProfile } = useAuth();
  const [code, setCode] = useState("");
  const [err, setErr] = useState<MessageKey | null>(null);
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const premium = isPremium(profile);
  const date = (iso: string) => new Date(iso).toLocaleDateString(locale === "ar" ? "ar-EG" : "en-GB", { day: "numeric", month: "long", year: "numeric" });

  async function activate() {
    const sb = getSupabase();
    if (!sb || !user || busy) return;
    if (!code.trim()) return setErr("auth.error.required");
    setErr(null); setBusy(true);
    const { data, error } = await sb.rpc("redeem_activation_code", { p_code: code });
    setBusy(false);
    if (error || typeof data !== "string") return setErr("auth.error.generic");
    if (data !== "ok") return setErr(ERR[data] ?? "auth.error.generic");
    setOk(true);
    await refreshProfile();
    setTimeout(() => window.location.reload(), 1500); // premium content appears after a fresh load (the lists are cached for the visit)
  }

  const card = "flex flex-col gap-3 bg-bg p-5";
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8">
      <h1 className="border-b-2 border-fg pb-3 text-h2 md:text-h1">{t("plans.title")}</h1>
      <div className="grid gap-4 md:grid-cols-2">
        <section className={`${card} ${!premium && user ? "border-4 border-orange" : "border-2 border-fg"}`}>
          <div className="flex items-center justify-between gap-2"><h2 className="text-h2">{t("plans.free")}</h2>{!premium && user && <Chip variant="solid">{t("plans.current")}</Chip>}</div>
          <p className="text-muted">{t("plans.freeDesc")}</p>
        </section>
        <section className={`${card} ${premium ? "border-4 border-orange" : "border-2 border-fg"}`}>
          <div className="flex items-center justify-between gap-2"><h2 className="text-h2">{t("plans.premium")}</h2>{premium && <Chip variant="solid">{t("plans.current")}</Chip>}</div>
          <p className="text-muted">{t("plans.premiumDesc")}</p>
          <p className="border-2 border-dashed border-muted p-2 text-small text-muted">{t("plans.price")}</p>
          {premium ? (
            <Notice>{t("plans.active")} {profile?.plan_until ? t("plans.until", { date: date(profile.plan_until) }) : t("plans.forever")}</Notice>
          ) : user ? (
            <div className="space-y-3">
              <TextField label={t("plans.codeLabel")} hint={t("plans.codeHint")} dir="ltr" autoCapitalize="characters" autoComplete="off" spellCheck={false}
                value={code} onChange={(e) => { setErr(null); setCode(e.target.value); }} onKeyDown={(e) => { if (e.key === "Enter") void activate(); }}
                error={err ? t(err) : null} />
              {ok && <Notice>{t("plans.ok")}</Notice>}
              <Button onClick={activate} aria-busy={busy}>{busy ? t("plans.activating") : t("plans.activate")}</Button>
            </div>
          ) : (
            <div className="space-y-2">
              <p>{t("plans.needAccount")}</p>
              <div className="flex flex-wrap gap-3">
                <Link href="/signup/" className="inline-flex min-h-11 items-center text-link underline underline-offset-4">{t("auth.signup")}</Link>
                <Link href="/signin/?next=/plans/" className="inline-flex min-h-11 items-center text-link underline underline-offset-4">{t("auth.signin")}</Link>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
