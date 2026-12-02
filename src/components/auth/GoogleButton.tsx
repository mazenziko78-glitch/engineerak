"use client";
import { useEffect, useState } from "react";
import { useI18n } from "@/i18n";
import { getSupabase } from "@/lib/supabase";
import { Button } from "../ui/Button";
import { Notice } from "../ui/Field";

/**
 * Continue with Google. It asks Supabase whether the Google provider is switched on first:
 * if it isn't, the visitor sees a clear message instead of being sent to a blank error page.
 */
export function GoogleButton({ next, onError }: { next: string; onError: (key: "auth.error.generic" | "auth.error.notConfigured") => void }) {
  const { t } = useI18n();
  const [enabled, setEnabled] = useState<boolean | null>(null); // null = unknown, try anyway

  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) return;
    fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } })
      .then((r) => r.json())
      .then((j: { external?: { google?: boolean } }) => setEnabled(j?.external?.google !== false))
      .catch(() => setEnabled(null));
  }, []);

  async function go() {
    const sb = getSupabase();
    if (!sb) return onError("auth.error.notConfigured");
    const { error } = await sb.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin + next, queryParams: { prompt: "select_account" } },
    });
    if (error) onError("auth.error.generic");
  }

  if (enabled === false) return <Notice dashed>{t("auth.googleOff")}</Notice>;
  return <Button variant="secondary" className="w-full" onClick={go}>{t("auth.google")}</Button>;
}
