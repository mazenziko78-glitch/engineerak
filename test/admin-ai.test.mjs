// Run: node --test test/admin-ai.test.mjs   (AI and Supabase are mocked)
import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import worker from "../worker/index.js";

const SELF = "https://engineerak.engineerak.workers.dev";
const UID = "11111111-2222-3333-4444-555555555555";
let role = "admin", disabled = false, authStatus = 200;
const realFetch = globalThis.fetch;
beforeEach(() => {
  role = "admin"; disabled = false; authStatus = 200;
  globalThis.fetch = async (url) => {
    const u = String(url);
    if (u.includes("/auth/v1/user")) return authStatus === 200 ? new Response(JSON.stringify({ id: UID }), { status: 200 }) : new Response("{}", { status: authStatus });
    if (u.includes("/rest/v1/profiles")) return new Response(JSON.stringify([{ role, is_disabled: disabled }]), { status: 200 });
    throw new Error("unexpected fetch " + u);
  };
});
afterEach(() => { globalThis.fetch = realFetch; });

function env(ai) {
  const calls = [];
  return { calls, SUPABASE_URL: "https://x.supabase.co", SUPABASE_ANON_KEY: "anon", ALLOWED_ORIGINS: "", ASSETS: { fetch: async () => new Response("a") },
    AI: { run: async (m, input) => { calls.push({ m, input }); return ai(m, input); } } };
}
const req = (path, body, { token = "tok", origin = SELF } = {}) => new Request(SELF + path, { method: "POST", headers: { "Content-Type": "application/json", Origin: origin, ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body) });

test("translate: admin gets translations back", async () => {
  const e = env(() => ({ response: '```json\n{"prompt":"ما هو المشتق؟","expl:a":"لأن الإجابة غير صحيحة"}\n```' }));
  const r = await worker.fetch(req("/api/translate", { target: "ar", items: { prompt: "What is the derivative?", "expl:a": "Because it is wrong" } }), e);
  assert.equal(r.status, 200);
  const j = await r.json();
  assert.equal(j.items.prompt, "ما هو المشتق؟");
  assert.match(e.calls[0].input.messages[0].content, /Arabic/);
});
test("translate: no token -> 401, student -> 403, disabled admin -> 403, bad token -> 403, AI never called", async () => {
  const e = env(() => ({ response: "{}" }));
  assert.equal((await worker.fetch(req("/api/translate", { target: "ar", items: { a: "x" } }, { token: "" }), e)).status, 401);
  role = "student";
  assert.equal((await worker.fetch(req("/api/translate", { target: "ar", items: { a: "x" } }), e)).status, 403);
  role = "admin"; disabled = true;
  assert.equal((await worker.fetch(req("/api/translate", { target: "ar", items: { a: "x" } }), e)).status, 403);
  disabled = false; authStatus = 401;
  assert.equal((await worker.fetch(req("/api/translate", { target: "ar", items: { a: "x" } }), e)).status, 403);
  assert.equal(e.calls.length, 0);
});
test("translate: teacher allowed; foreign origin blocked; not configured -> 500", async () => {
  role = "teacher";
  const e = env(() => ({ response: '{"a":"س"}' }));
  assert.equal((await worker.fetch(req("/api/translate", { target: "ar", items: { a: "x" } }), e)).status, 200);
  assert.equal((await worker.fetch(req("/api/translate", { target: "ar", items: { a: "x" } }, { origin: "https://evil.example" }), e)).status, 403);
  const e2 = env(() => ({})); delete e2.SUPABASE_URL;
  assert.equal((await worker.fetch(req("/api/translate", { target: "ar", items: { a: "x" } }), e2)).status, 500);
});
test("translate: bad input 400; unreadable reply falls back then 502; quota -> 429", async () => {
  const e = env(() => ({ response: "sorry" }));
  assert.equal((await worker.fetch(req("/api/translate", { target: "fr", items: { a: "x" } }), e)).status, 400);
  assert.equal((await worker.fetch(req("/api/translate", { target: "ar", items: {} }), e)).status, 400);
  assert.equal((await worker.fetch(req("/api/translate", { target: "ar", items: { a: "x" } }), e)).status, 502);
  assert.equal(e.calls.length, 2);
  const q = env(() => { throw new Error("4006: you have used up your daily free allocation of 10,000 neurons"); });
  assert.equal((await worker.fetch(req("/api/translate", { target: "ar", items: { a: "x" } }), q)).status, 429);
  assert.equal(q.calls.length, 1);
});

test("tutor endpoint still works untouched", async () => {
  const e = env(() => ({ response: "ok" }));
  const r = await worker.fetch(new Request(SELF + "/api/tutor", { method: "POST", headers: { "Content-Type": "application/json", Origin: SELF }, body: JSON.stringify({ lang: "en", mode: "chat", context: { pageType: "general" }, messages: [{ role: "user", content: "hi" }] }) }), e);
  assert.equal(r.status, 200);
});
