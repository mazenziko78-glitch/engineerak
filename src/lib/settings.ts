import { getSupabase } from "./supabase";

export interface SiteSettings {
  maintenance_on: boolean;
  maintenance_title_en: string; maintenance_title_ar: string;
  maintenance_message_en: string; maintenance_message_ar: string;
  maintenance_eta: string | null;
  announcement_on: boolean;
  announcement_text_en: string | null; announcement_text_ar: string | null; announcement_url: string | null;
  free_until: string | null;
  signups_open: boolean;
  soon_only: boolean;
}
export const SETTINGS_COLS = "maintenance_on,maintenance_title_en,maintenance_title_ar,maintenance_message_en,maintenance_message_ar,maintenance_eta,announcement_on,announcement_text_en,announcement_text_ar,announcement_url,free_until,signups_open,soon_only";

/** Public read of the single settings row. Returns null on ANY problem, so the site then opens normally (never locks everyone out). */
export async function fetchSettings(): Promise<SiteSettings | null> {
  try {
    const sb = getSupabase();
    if (!sb) return null;
    const { data, error } = await sb.from("site_settings").select(SETTINGS_COLS).eq("id", 1).maybeSingle();
    return error || !data ? null : (data as SiteSettings);
  } catch { return null; }
}
