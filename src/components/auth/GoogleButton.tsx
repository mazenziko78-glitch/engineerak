"use client";
import { useI18n } from "@/i18n";
import { getSupabase } from "@/lib/supabase";
import { Button } from "../ui/Button";

/** Continue with Google. Needs the Google provider switched on in Supabase (see README). */
export function GoogleButton({ next, onError }: { next: string; onError: (key: "auth.error.generic" | "auth.error.notConfigured") => void }) {
  const { t } = useI18n();
  async function go() {
    const sb = getSupabase();
    if (!sb) return onError("auth.error.notConfigured");
    const { error } = await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: window.location.origin + next } });
    if (error) onError("auth.error.generic");
  }
  return <Button variant="secondary" className="w-full" onClick={go}>{t("auth.google")}</Button>;
}
