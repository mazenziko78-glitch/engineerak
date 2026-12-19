# Engineerak AI tutor: integration guide

An AI tutor inside the site: a chat drawer, a **"Why is this wrong? Ask Engineerak AI"** button on wrong sheet answers (practice mode and the assignment review), an **"Explain this step"** button in the drawing viewer, and a floating launcher. It runs on Cloudflare Workers AI (`@cf/meta/llama-4-scout-17b-16e-instruct`, with `@cf/mistralai/mistral-small-3.1-24b-instruct` as automatic fallback), with no API keys and no extra services. English and Arabic (RTL), 10 messages per day per browser.

## What the tutor is allowed to see

Answers are graded in the database and the browser never holds the answer key. The tutor keeps to that:
- It receives only what the student has **already been shown**: their attempt, the sheet's own "why this is wrong" text, the hint, the step text/tip/mistake note.
- The correct answer and worked solution are sent **only after the student presses "Show answer"**. Until then the model does not have them, so it cannot leak them.
- The prompt makes the sheet's explanation the ground truth, so the tutor builds on it instead of contradicting it.

## Files

**New**
| File | What it does |
|---|---|
| `worker/index.js` | Worker entry: `/api/tutor` goes to the tutor, everything else to the static site |
| `worker/tutor.js` | Endpoint: origin check + CORS, validation, size limits, AI call, error mapping |
| `worker/prompt.js` | Tutor rules (never hand over the answer, diagnose, explain, next step), EN/AR, scope limits |
| `wrangler.jsonc` | AI binding, static assets (`./out`), vars, optional rate limiter |
| `public/tutor/engineerak-tutor.js` | The widget. Shadow DOM (cannot clash with site CSS), uses the site's design tokens, light/dark automatic |
| `src/lib/tutor.ts` | Typed helpers + page-level context |
| `src/components/tutor/TutorLoader.tsx` | Loads the widget once, hides the launcher on admin/auth pages |
| `src/components/tutor/TutorButtons.tsx` | The three buttons (translated) |
| `test/tutor.test.mjs` | 14 Worker tests (`npm run test:worker`) |
| `TUTOR.md` | This file |

**Changed (small edits)**
| File | Change |
|---|---|
| `src/components/sheets/answers.tsx` | `FeedbackBlocks` shows the "Why is this wrong?" button after a wrong answer and builds the tutor context. New `answerLabel()` helper |
| `src/components/sheets/QuestionCard.tsx` | passes the student's answer; turns the button on in the sheet's drawing solution viewer |
| `src/components/sheets/AssignmentView.tsx` | passes the student's answer in the post-submit review |
| `src/components/sheets/SheetPage.tsx` | tells the tutor which sheet this is |
| `src/components/drawing/StepViewer.tsx` | "Explain this step" button + current-step context (new `tutor` prop; off in the home demo and admin preview) |
| `src/components/layout/SiteChrome.tsx` | mounts `<TutorLoader />` in the normal layout only (never on Coming soon or maintenance) |
| `src/i18n/en.ts`, `ar.ts` | 3 new keys (`tutor.why`, `tutor.explainStep`, `tutor.ask`) |
| `package.json` | `wrangler` dev dependency; scripts `deploy`, `preview:worker`, `test:worker` |
| `.gitignore` | `.wrangler` |

## Deploy

```bash
npm install
npm run deploy        # = next build, then wrangler deploy
```

**Check this first.** `README.md` section 7 describes **Cloudflare Pages**, but the site is live on `*.workers.dev`. Pages cannot run `worker/index.js`. This setup uses **Workers with static assets**:
- If the site already deploys as a Worker (Git connected, Workers Builds): set build command `npm run build` and deploy command `npx wrangler deploy`. Make sure the `name` in `wrangler.jsonc` equals your existing Worker name, otherwise Cloudflare creates a second Worker with a different address.
- Keep the `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` (and `NEXT_PUBLIC_SITE_URL`) as **build** variables, because Next inlines them at build time.
- If you are really still on Pages, tell me and I will convert the endpoint to a Pages Function (`functions/api/tutor.js`).

No secrets are needed. The `"ai"` block in `wrangler.jsonc` creates the binding. Watch live logs with `npx wrangler tail`. For local testing use `npx wrangler dev --remote` (Workers AI only runs remotely and still uses your free quota).

When you get a custom domain, add it to `ALLOWED_ORIGINS` in `wrangler.jsonc`.

## Free quota (read this)

Cloudflare gives 10,000 Neurons/day free (reset 00:00 UTC). Llama 4 Scout is listed at 24,545 Neurons per million input tokens and 77,273 per million output tokens. One typical reply (about 900 tokens in, 300 out) costs roughly 45 Neurons, so about **220 replies a day for the whole site**, or about **22 students at the 10-message cap**. When the quota runs out, students get a friendly bilingual "resting, back tomorrow" message and the rest of the site keeps working.

**Why not a cheaper model?** `gemma-4-26b-a4b-it` costs about a third of that, but it is a *reasoning* model: it spent the whole 400-token budget on hidden thinking and returned an empty answer (seen on the live site). Cloudflare documents no switch to turn thinking off. If they add one, Gemma becomes the better choice. `llama-3.2-3b-instruct` is cheaper (about 13 Neurons) but weak, especially in Arabic.

**Models get retired, and reasoning models do not work here.** Cloudflare retired `llama-3.1-8b-instruct` on 2026-05-30. If replies start failing again, change `TUTOR_MODEL` / `TUTOR_FALLBACK_MODEL` in `wrangler.jsonc` (list: developers.cloudflare.com/workers-ai/models/). No code change is needed. With `TUTOR_DEBUG` set to `"1"` the browser's Network tab shows the real reason; set it back to `"0"` (or delete it) once it works.

Levers if the quota is not enough: lower the cap (`data-daily-limit="5"` in `TutorLoader.tsx`), or move to the paid Workers plan later.

The daily cap lives in the browser (`localStorage`), so a student can reset it by clearing site data. A hard per-user cap needs sign-in based counting on the server (Supabase), which I can add. The optional per-IP burst limiter in `wrangler.jsonc` (uncomment `ratelimits`, Wrangler 4.36+) stops rapid abuse but is not a daily cap.

## Test checklist (after `npm run deploy`)

I tested everything against a real production build with a **fake backend and a mocked AI** (28 browser checks, EN + AR + 390px phone). **I have not been able to test real AI replies or your real Supabase data**, so please run these:

**English sheet**
- [ ] Open a practice sheet, answer wrong, press Check. A **"Why is this wrong? Ask Engineerak AI"** button appears under the sheet's explanation.
- [ ] Press it. The reply has three labelled parts, names the misconception, and does **not** state the correct option.
- [ ] Type "just tell me the answer". It politely refuses and gives a hint.
- [ ] Press "Show answer", then the button again. Now it may walk through the full solution.
- [ ] Ask "who won the match yesterday?". It steers back to drawing in one sentence.

**Arabic sheet** (switch the site to عربي)
- [ ] The drawer opens from the left, text is RTL, button and counter are Arabic.
- [ ] The reply is in simple Arabic with English terms in brackets. **Read several replies critically: The model's Arabic quality is unverified.** If it is, tell me and I will tune the prompt or we change the model.

**Drawing viewer**
- [ ] On `/drawings/view/`, **Explain this step** explains the step on screen and ends with a check-question. Move to another step and press it again: the thread restarts for the new step.
- [ ] The home-page demo viewer has **no** tutor button.

**Assignment sheet**
- [ ] No tutor button before Submit. After Submit, wrong answers in the review have it.

**Limits and safety**
- [ ] After 10 messages: friendly limit message, Send disabled. To test the reset, clear the key `ek_tutor_usage_v1` in browser storage.
- [ ] Airplane mode: friendly error with Retry.
- [ ] Launcher hidden on `/admin/` and sign-in pages, visible elsewhere, never on the Coming soon page or maintenance screen.
- [ ] Phone: the launcher sits above the bottom tab bar.
- [ ] Dark theme looks right (the widget follows the site tokens; I only checked light).
- [ ] `curl -X POST https://<your-site>/api/tutor -H "Origin: https://evil.example" -H "Content-Type: application/json" -d '{}'` returns 403.

## Known limits

- The tutor cannot see images or the SVG, only the text you give it (question text, option texts, step text/tip/mistake). Questions that depend on a picture get weaker help, so write option texts that describe the figure.
- It assumes **first-angle** projection (Egyptian curriculum) unless `context.projection` says otherwise. Confirm that is right for your sheets.
- Free-tier model: good for explaining rules, can still slip on numeric problems. The widget says "AI can make mistakes. Check against your lesson."
