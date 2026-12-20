// POST /api/translate — admin-only EN <-> AR translation for the question editor (Workers AI).
// Why admin-only: it spends the shared free Neuron quota that the student tutor also uses.
// The caller's Supabase session token is verified against Supabase (needs SUPABASE_URL + SUPABASE_ANON_KEY in wrangler.jsonc vars).
import { extractReply } from "./tutor.js";

const DEFAULT_MODEL = "@cf/meta/llama-4-scout-17b-16e-instruct";
const DEFAULT_FALLBACK = "@cf/mistralai/mistral-small-3.1-24b-instruct";
const LIMITS = { maxBodyBytes: 24_000, maxItems: 40, maxItemChars: 1_500, maxKeyChars: 40 };

const MESSAGES = {
  bad_request: "Bad request.",
  forbidden_origin: "Not allowed from this site.",
  unauthorized: "Sign in as an admin first.",
  forbidden: "Only admins and teachers can translate.",
  not_configured: "Translation is not set up: add SUPABASE_URL and SUPABASE_ANON_KEY to wrangler.jsonc vars.",
  quota_exhausted: "The AI free quota is used up for today. Try again tomorrow.",
  ai_error: "The translator couldn't answer. Try again in a minute.",
  method_not_allowed: "Use POST.",
};

export function isQuotaError(err) {
  return /4006|neuron|daily free allocation|quota|capacity/i.test(String(err?.message || err || ""));
}

export function allowed(request, env) {
  const origin = request.headers.get("Origin");
  if (!origin) return true;
  if (origin === new URL(request.url).origin) return true;
  return String(env.ALLOWED_ORIGINS || "").split(",").map((s) => s.trim()).filter(Boolean).includes(origin);
}

export function reply(status, body) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
}
export const fail = (status, code, extra = {}) => reply(status, { ok: false, error: code, message: MESSAGES[code], ...extra });

/** Returns true only for a signed-in, enabled admin/teacher. Throws on a Supabase outage. */
export async function isStaff(token, env) {
  const base = String(env.SUPABASE_URL).replace(/\/+$/, "");
  const headers = { apikey: env.SUPABASE_ANON_KEY, Authorization: `Bearer ${token}` };
  const u = await fetch(`${base}/auth/v1/user`, { headers });
  if (u.status === 401 || u.status === 403) return false;
  if (!u.ok) throw new Error(`auth ${u.status}`);
  const id = (await u.json())?.id;
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return false;
  const p = await fetch(`${base}/rest/v1/profiles?id=eq.${id}&select=role,is_disabled`, { headers });
  if (!p.ok) throw new Error(`profile ${p.status}`);
  const row = (await p.json())?.[0];
  return !!row && !row.is_disabled && (row.role === "admin" || row.role === "teacher");
}

function systemPrompt(target) {
  const to = target === "ar" ? "Arabic" : "English";
  const style = target === "ar"
    ? "Use clear, simple Arabic that an Egyptian prep-year engineering student understands (Modern Standard Arabic, light wording, no slang). Keep well-known technical terms accurate; the English term may follow in parentheses only if it helps."
    : "Use clear, simple English for a first-year engineering student.";
  return [
    `You translate text for an engineering-student website into ${to}.`,
    style,
    "Input is a JSON object: keys are ids, values are texts. Reply with ONLY a JSON object with exactly the same keys and the translated texts. No markdown fences, no comments.",
    "Rules: translate faithfully, do not solve, explain, shorten or add anything. Keep numbers, math expressions (x^2 + 1, f'(x), sin 30°), variable names, units (mm, cm, N), single letters like A B C D, and Markdown/line breaks exactly as they are. Do not translate inside code or formulas.",
    "If a text is already in the target language, return it unchanged.",
  ].join("\n");
}

export function parseItems(raw, keys) {
  const s = raw.indexOf("{"), e = raw.lastIndexOf("}");
  if (s < 0 || e <= s) return null;
  let obj;
  try { obj = JSON.parse(raw.slice(s, e + 1)); } catch { return null; }
  const out = {};
  for (const k of keys) if (typeof obj?.[k] === "string" && obj[k].trim()) out[k] = obj[k].trim();
  return Object.keys(out).length ? out : null;
}

/** Shared checks for the admin AI endpoints. Returns a Response to send, or null when the caller is a signed-in admin/teacher. */
export async function adminGate(request, env) {
  if (request.method === "OPTIONS") return new Response(null, { status: allowed(request, env) ? 204 : 403 });
  if (request.method !== "POST") return fail(405, "method_not_allowed");
  if (!allowed(request, env)) return fail(403, "forbidden_origin");
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) return fail(500, "not_configured");
  const token = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return fail(401, "unauthorized");
  try {
    if (!(await isStaff(token, env))) return fail(403, "forbidden");
  } catch (err) {
    console.error("admin auth check failed", err?.message || err);
    return fail(502, "ai_error", env.TUTOR_DEBUG === "1" ? { detail: `auth check: ${err?.message || err}` } : {});
  }
  return null;
}

/** Runs the main model, then the fallback. `parse(rawText)` returns the usable value or null. */
export async function runParsed(env, messages, maxTokens, parse) {
  const fallback = env.TUTOR_FALLBACK_MODEL === undefined ? DEFAULT_FALLBACK : env.TUTOR_FALLBACK_MODEL;
  const main = env.TUTOR_MODEL || DEFAULT_MODEL;
  let lastError = null;
  for (const m of [main, ...(fallback && fallback !== main ? [fallback] : [])]) {
    try {
      const out = parse(extractReply(await env.AI.run(m, { messages, max_tokens: maxTokens, temperature: 0.1 })));
      if (out) return { out };
      lastError = new Error(`${m}: unreadable reply`);
    } catch (err) {
      lastError = err;
      if (isQuotaError(err)) return { quota: true, lastError };
    }
  }
  return { lastError };
}

export function aiFailure(env, r) {
  if (r.quota) return fail(429, "quota_exhausted");
  return fail(502, "ai_error", env.TUTOR_DEBUG === "1" ? { detail: String(r.lastError?.message || r.lastError).slice(0, 300) } : {});
}

export async function handleTranslate(request, env) {
  const denied = await adminGate(request, env);
  if (denied) return denied;

  const text = await request.text();
  if (new TextEncoder().encode(text).length > LIMITS.maxBodyBytes) return fail(413, "bad_request");
  let body;
  try { body = JSON.parse(text); } catch { return fail(400, "bad_request"); }
  const target = body?.target === "ar" ? "ar" : body?.target === "en" ? "en" : null;
  if (!target || !body.items || typeof body.items !== "object" || Array.isArray(body.items)) return fail(400, "bad_request");

  const items = {};
  for (const [k, v] of Object.entries(body.items)) {
    if (typeof v !== "string" || !v.trim() || k.length > LIMITS.maxKeyChars) continue;
    if (v.length > LIMITS.maxItemChars) return fail(400, "bad_request", { detail: `"${k}" is too long.` });
    items[k] = v;
  }
  const keys = Object.keys(items);
  if (!keys.length || keys.length > LIMITS.maxItems) return fail(400, "bad_request");
  if (!env.AI) return fail(500, "ai_error", { detail: "AI binding missing." });

  const r = await runParsed(env, [{ role: "system", content: systemPrompt(target) }, { role: "user", content: JSON.stringify(items) }], 2000, (raw) => parseItems(raw, keys));
  return r.out ? reply(200, { ok: true, items: r.out }) : aiFailure(env, r);
}
