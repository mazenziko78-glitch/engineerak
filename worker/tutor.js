// POST /api/tutor — Engineerak AI Tutor endpoint (Cloudflare Workers AI).
import { buildSystemPrompt, buildContextBlock, syntheticUserMessage } from "./prompt.js";

// Models are retired by Cloudflare from time to time (llama-3.1-8b-instruct was retired on 2026-05-30).
// Change them in wrangler.jsonc (TUTOR_MODEL / TUTOR_FALLBACK_MODEL), no code change needed.
// Use NON-reasoning models: reasoning models (e.g. gemma-4) spend max_tokens on hidden "thinking" and return an empty answer.
const DEFAULT_MODEL = "@cf/meta/llama-4-scout-17b-16e-instruct";
const DEFAULT_FALLBACK = "@cf/mistralai/mistral-small-3.1-24b-instruct";

const LIMITS = {
  maxBodyBytes: 16_000,   // whole request
  maxHistory: 6,          // last N chat turns sent to the model
  maxMsgChars: 1_000,     // per chat message
  maxFieldChars: 600,     // per context field
  maxQuestionChars: 1_200,
  maxOptions: 8,
  maxOptionChars: 200,
};

const MODES = new Set(["chat", "explain_wrong", "explain_step"]);
const PAGE_TYPES = new Set(["lesson", "sheet", "drawing", "general"]);
const QUESTION_TYPES = new Set(["mcq", "true_false", "numeric", "order_steps", "multipart", "drawing"]);

const ERRORS = {
  bad_request: ["Something was wrong with that request. Please try again.", "في مشكلة في الطلب. جرّب تاني."],
  forbidden_origin: ["This tutor only works on Engineerak.", "المساعد ده شغال على موقع Engineerak بس."],
  rate_limited: ["You're sending messages too fast. Wait a moment and try again.", "إنت بتبعت بسرعة شوية. استنى لحظة وجرّب تاني."],
  quota_exhausted: [
    "Engineerak AI has answered a lot of students today and is resting. It will be back tomorrow. Meanwhile, the sheet's own explanation and the step viewer are still available.",
    "Engineerak AI جاوب طلبة كتير النهارده ومحتاج يرتاح، وهيرجع بكرة. لحد ما يرجع، شرح الشيت وعارض الخطوات موجودين.",
  ],
  ai_error: ["The tutor couldn't answer right now. Please try again in a minute.", "المساعد مقدرش يرد دلوقتي. جرّب تاني كمان دقيقة."],
  not_found: ["Not found.", "مش موجود."],
  method_not_allowed: ["Use POST.", "استخدم POST."],
};

// ---------- helpers ----------

function allowedOrigins(env) {
  return String(env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

function isOriginAllowed(request, env) {
  const origin = request.headers.get("Origin");
  if (!origin) return true; // non-browser / same-origin GET; POST from browsers always carries Origin
  const self = new URL(request.url).origin;
  if (origin === self) return true;
  const list = allowedOrigins(env);
  return list.includes("*") || list.includes(origin);
}

export function corsHeaders(request, env) {
  const h = {
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
  const origin = request.headers.get("Origin");
  if (origin && isOriginAllowed(request, env)) h["Access-Control-Allow-Origin"] = origin;
  return h;
}

function json(request, env, status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...corsHeaders(request, env),
    },
  });
}

function fail(request, env, status, code, lang = "en", extra = {}) {
  const [en, ar] = ERRORS[code] || ERRORS.ai_error;
  return json(request, env, status, { ok: false, error: { code, message: lang === "ar" ? ar : en }, ...extra });
}

// strip control chars (keep \n and \t), trim, cap length
function clean(value, max) {
  if (value === undefined || value === null) return undefined;
  if (typeof value === "number") value = String(value);
  if (typeof value !== "string") return undefined;
  const s = value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
  if (!s) return undefined;
  return s.length > max ? s.slice(0, max) + "…" : s;
}

// ---------- validation ----------

export function validatePayload(body) {
  if (!body || typeof body !== "object" || Array.isArray(body)) return { error: "Body must be a JSON object." };

  const lang = body.lang === "ar" ? "ar" : body.lang === "en" || body.lang === undefined ? "en" : null;
  if (!lang) return { error: "lang must be 'en' or 'ar'." };

  const mode = body.mode ?? "chat";
  if (!MODES.has(mode)) return { error: "mode must be chat, explain_wrong or explain_step." };

  // context
  const raw = body.context && typeof body.context === "object" ? body.context : {};
  const ctx = {};
  if (raw.pageType !== undefined) {
    if (!PAGE_TYPES.has(raw.pageType)) return { error: "context.pageType is invalid." };
    ctx.pageType = raw.pageType;
  }
  if (raw.questionType !== undefined && QUESTION_TYPES.has(raw.questionType)) ctx.questionType = raw.questionType;
  for (const k of ["title", "topic", "studentAnswer", "attempt", "explanationShown", "hintShown",
                   "revealedAnswer", "revealedSolution", "stepText", "stepTip", "stepMistake", "projection"]) {
    const v = clean(raw[k], k === "revealedSolution" || k === "explanationShown" ? LIMITS.maxQuestionChars : LIMITS.maxFieldChars);
    if (v) ctx[k] = v;
  }
  const q = clean(raw.question, LIMITS.maxQuestionChars);
  if (q) ctx.question = q;
  if (raw.step !== undefined) {
    if (typeof raw.step === "object" && raw.step) {
      const n = clean(raw.step.n, 10);
      const t = clean(raw.step.title, 200);
      const s = [n && `Step ${n}`, t].filter(Boolean).join(" — ");
      if (s) ctx.step = s;
    } else {
      const s = clean(raw.step, 200);
      if (s) ctx.step = s;
    }
  }
  if (raw.options !== undefined) {
    if (!Array.isArray(raw.options)) return { error: "context.options must be an array." };
    const opts = raw.options.slice(0, LIMITS.maxOptions).map((o) => clean(o, LIMITS.maxOptionChars)).filter(Boolean);
    if (opts.length) ctx.options = opts;
  }

  // messages
  let messages = [];
  if (body.messages !== undefined) {
    if (!Array.isArray(body.messages)) return { error: "messages must be an array." };
    for (const m of body.messages) {
      if (!m || (m.role !== "user" && m.role !== "assistant")) return { error: "Each message needs role 'user' or 'assistant'." };
      const c = clean(m.content, LIMITS.maxMsgChars);
      if (c) messages.push({ role: m.role, content: c });
    }
  }
  messages = messages.slice(-LIMITS.maxHistory);
  while (messages.length && messages[0].role !== "user") messages.shift();

  if (mode === "chat") {
    if (!messages.length || messages[messages.length - 1].role !== "user") {
      return { error: "chat mode needs a final user message." };
    }
  } else if (!messages.length || messages[messages.length - 1].role !== "user") {
    // button-triggered: synthesize the student's question
    messages.push({ role: "user", content: syntheticUserMessage(mode, lang, ctx) });
  }
  if (mode === "explain_wrong" && !ctx.question && !ctx.studentAnswer) {
    return { error: "explain_wrong needs context.question or context.studentAnswer." };
  }

  return { value: { lang, mode, context: ctx, messages } };
}

function isQuotaError(err) {
  const msg = String(err?.message || err || "");
  return /4006|neuron|daily free allocation|quota|capacity/i.test(msg);
}

// Workers AI models answer in one of two shapes: { response } (older) or OpenAI-style { choices[0].message.content } (newer).
export function extractReply(result) {
  let text = result?.response ?? result?.result?.response ?? result?.choices?.[0]?.message?.content ?? result?.output_text;
  if (Array.isArray(text)) text = text.map((p) => (typeof p === "string" ? p : p?.text ?? "")).join("");
  if (typeof text !== "string") return "";
  // some models wrap their reasoning in <think>…</think>: never show it to students
  return text.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
}

// ---------- handler ----------

export async function handleTutor(request, env) {
  if (request.method === "OPTIONS") {
    if (!isOriginAllowed(request, env)) return new Response(null, { status: 403 });
    return new Response(null, { status: 204, headers: corsHeaders(request, env) });
  }
  if (request.method !== "POST") return fail(request, env, 405, "method_not_allowed");
  if (!isOriginAllowed(request, env)) return fail(request, env, 403, "forbidden_origin");

  const ct = request.headers.get("Content-Type") || "";
  if (!ct.includes("application/json")) return fail(request, env, 415, "bad_request", "en", { detail: "Content-Type must be application/json." });

  const text = await request.text();
  if (new TextEncoder().encode(text).length > LIMITS.maxBodyBytes) {
    return fail(request, env, 413, "bad_request", "en", { detail: "Request too large." });
  }
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    return fail(request, env, 400, "bad_request", "en", { detail: "Invalid JSON." });
  }

  const { value, error } = validatePayload(body);
  const lang = body?.lang === "ar" ? "ar" : "en";
  if (error) return fail(request, env, 400, "bad_request", lang, { detail: error });

  // Optional per-IP burst limiter (Workers Rate Limiting binding; see wrangler.jsonc).
  if (env.TUTOR_LIMITER) {
    const key = request.headers.get("CF-Connecting-IP") || "anon";
    try {
      const { success } = await env.TUTOR_LIMITER.limit({ key });
      if (!success) return fail(request, env, 429, "rate_limited", lang);
    } catch {
      /* limiter unavailable: don't block students */
    }
  }

  if (!env.AI) return fail(request, env, 500, "ai_error", lang, { detail: "AI binding missing." });

  const system = `${buildSystemPrompt(value.lang, value.mode)}\n\n${buildContextBlock(value.context)}`;
  const maxTokens = Math.min(Math.max(parseInt(env.TUTOR_MAX_TOKENS || "400", 10) || 400, 150), 600);
  const model = env.TUTOR_MODEL || DEFAULT_MODEL;
  const fallback = env.TUTOR_FALLBACK_MODEL === undefined ? DEFAULT_FALLBACK : env.TUTOR_FALLBACK_MODEL;
  const input = {
    messages: [{ role: "system", content: system }, ...value.messages],
    max_tokens: maxTokens,
    temperature: 0.4,
  };
  const debug = env.TUTOR_DEBUG === "1";

  // Try the main model, then the fallback. A thrown error OR an empty answer counts as a failure
  // (quota errors stop immediately: the fallback would hit the same quota).
  const models = [model, ...(fallback && fallback !== model ? [fallback] : [])];
  let result, reply = "", usedModel = model, lastError = null, quotaHit = false;
  for (const m of models) {
    usedModel = m;
    try {
      result = await env.AI.run(m, input);
      reply = extractReply(result);
      if (reply) { lastError = null; break; }
      lastError = new Error("empty reply: " + JSON.stringify(result).slice(0, 300));
      console.error("tutor empty reply", m, JSON.stringify(result).slice(0, 300));
    } catch (err) {
      lastError = err;
      console.error("tutor model failed", m, err?.message || err);
      if (isQuotaError(err)) { quotaHit = true; break; }
    }
  }
  if (!reply) {
    if (quotaHit) return fail(request, env, 429, "quota_exhausted", lang);
    // TUTOR_DEBUG=1 (wrangler.jsonc vars) shows the real reason in the response. Turn it off when everything works.
    return fail(request, env, 502, "ai_error", lang, debug ? { detail: `${usedModel}: ${String(lastError?.message || lastError).slice(0, 400)}` } : {});
  }

  return json(request, env, 200, {
    ok: true,
    reply,
    lang: value.lang,
    mode: value.mode,
    ...(debug ? { model: usedModel } : {}),
    ...(result.usage ? { usage: result.usage } : {}),
  });
}
