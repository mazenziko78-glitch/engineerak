import { getSupabase } from "@/lib/supabase";

export type AiFail = "auth" | "quota" | "config" | "failed";
export type AdminAi<T> = ({ ok: true } & T) | { ok: false; reason: AiFail };

/** Calls an admin-only Worker endpoint with the signed-in session token. */
async function adminPost<T>(path: string, body: unknown): Promise<AdminAi<T>> {
  const sb = getSupabase();
  const token = sb ? (await sb.auth.getSession()).data.session?.access_token : null;
  if (!token) return { ok: false, reason: "auth" };
  try {
    const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` }, body: JSON.stringify(body) });
    const data = await res.json().catch(() => null);
    if (res.ok && data?.ok) return data as { ok: true } & T;
    if (res.status === 401 || res.status === 403) return { ok: false, reason: "auth" };
    if (res.status === 429) return { ok: false, reason: "quota" };
    if (data?.error === "not_configured") return { ok: false, reason: "config" };
  } catch { /* network */ }
  return { ok: false, reason: "failed" };
}

/** Admin-only: translate texts to `target` (EN <-> AR). */
export const translateItems = (target: "ar" | "en", items: Record<string, string>) => adminPost<{ items: Record<string, string> }>("/api/translate", { target, items });
