# Import questions from pasted text (no AI) + optional AI translate

## 1) Import from pasted text — rules only, no AI, no setup, no quota
Admin > Sheets > a sheet > "Import from pasted text". Paste:

    1) Find f'(x) for f(x) = x^2 + 1
    A) 2x
    B) x
    C) 2
    D) 1
    Answer: A
    Why A: the power rule gives 2x.
    Why B: you forgot the exponent.
    Hint: d/dx x^n = n x^(n-1)

    2) The top view is above the front view in first angle.
    Answer: False
    Why false: it is drawn below.

    3) Length of the line?
    Answer: 12.5 mm

- Question = a number then ) or . or -   (Arabic digits work too)
- Choices = A) B) C) D) or أ) ب) ج) د) — one per line or all on one line
- Right answer = "Answer: B" (الإجابة: ب) or a * / ✓ after the choice. Not marked -> you pick it in the preview. Nothing is ever guessed.
- Reasons: "Why A: ..." / "Why B is wrong: ..." / "B wrong: ..." for one choice. "Why wrong: ..." (or "Wrong: ...", "ليه غلط: ...") for EVERY wrong choice, "Why correct: ..." (or "Correct: ...") for the right one. Use "Answer:" (not "Correct:") to mark the answer.
- Optional: "Hint: ..." and "Solution: ..."
- ARABIC: a line starting with `AR:` (or `ع:`) right under any line gives its Arabic version: question, choice, Why-reason, Hint, Solution. Example:

      1) Which view is on top?
      AR: أي مسقط في الأعلى؟
      A) Plan
      AR: المسقط الأفقي
      Why wrong: not this one.
      AR: مش ده.
- No choices + Answer True/False (صح/غلط) = true/false. No choices + Answer 12.5 mm = numeric.
- Arabic-only text is also copied into the English field (the site needs it); use "Translate empty fields" or edit it later.
Nothing is saved until you press "Save N questions".
Tests: node --test test/parse-sheet.test.mjs

## 2) "Translate empty fields (AI)" — optional, needs 2 lines in wrangler.jsonc vars
    "SUPABASE_URL": "https://YOUR-PROJECT.supabase.co",
    "SUPABASE_ANON_KEY": "sb_publishable_xxxxxxxx",
Same values as NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY (public, not secrets). The Worker uses them to check that the caller is an admin/teacher,
so students cannot spend the AI quota. Without them the button just says translation isn't set up; import still works.
Tests: node --test test/admin-ai.test.mjs
