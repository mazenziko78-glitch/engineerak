"use client";
import { useEffect, useState } from "react";
import { getSupabase } from "./supabase";
import { social } from "./nav";

export interface Contact { email: string; handle: string; instagram: string; facebook: string; tiktok: string }
const DEFAULT: Contact = { email: social.contactEmail, handle: social.handle, instagram: social.instagram, facebook: social.facebook, tiktok: social.tiktok };
const httpUrl = (u: string | null | undefined) => (u && /^https?:\/\//.test(u.trim()) ? u.trim() : "");
let cached: Promise<Contact> | null = null;

/** Contact email and social links the admin set in Admin > Pages and contact. Falls back to defaults if anything fails. */
export function getContact(): Promise<Contact> {
  cached ??= (async () => {
    try {
      const sb = getSupabase();
      if (!sb) return DEFAULT;
      const { data, error } = await sb.from("site_settings").select("contact_email,social_handle,social_instagram,social_facebook,social_tiktok").eq("id", 1).maybeSingle();
      if (error || !data) return DEFAULT;
      const d = data as Record<string, string | null>;
      return { email: (d.contact_email ?? "").trim(), handle: d.social_handle?.trim() || DEFAULT.handle, instagram: httpUrl(d.social_instagram), facebook: httpUrl(d.social_facebook), tiktok: httpUrl(d.social_tiktok) };
    } catch { return DEFAULT; }
  })();
  return cached;
}
export function useContact(): Contact {
  const [c, setC] = useState(DEFAULT);
  useEffect(() => { let on = true; void getContact().then((v) => { if (on) setC(v); }); return () => { on = false; }; }, []);
  return c;
}

export type PageSlug = "about" | "terms" | "privacy" | "contact";
export async function getPage(slug: PageSlug): Promise<{ body_en: string | null; body_ar: string | null } | null> {
  try {
    const sb = getSupabase();
    if (!sb) return null;
    const { data, error } = await sb.from("site_pages").select("body_en,body_ar").eq("slug", slug).maybeSingle();
    return error ? null : (data as { body_en: string | null; body_ar: string | null } | null);
  } catch { return null; }
}
