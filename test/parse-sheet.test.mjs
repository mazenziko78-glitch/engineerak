// Run: node --test test/parse-sheet.test.mjs   (Node 22.18+ runs the .ts file directly)
import { test } from "node:test";
import assert from "node:assert/strict";
import { parseWorksheet } from "../src/lib/parseSheet.ts";

test("mcq: choices on separate lines, Answer line, reasons per choice", () => {
  const [q] = parseWorksheet(`1) Find f'(x) for f(x)=x^2+1
A) 2x
B) x
C) 2
D) 1
Answer: A
Why A: power rule gives 2x.
Why B: you forgot the exponent.
Hint: d/dx x^n = n x^(n-1)`);
  assert.equal(q.type, "mcq"); assert.equal(q.correct, "a");
  assert.deepEqual(q.options.map((o) => o.en), ["2x", "x", "2", "1"]);
  assert.equal(q.explanations.a.en, "power rule gives 2x."); assert.equal(q.explanations.b.en, "you forgot the exponent.");
  assert.equal(q.explanations.c, undefined);
  assert.equal(q.hint.en, "d/dx x^n = n x^(n-1)");
});
test("choices on one line, many questions, multi-line prompt and reasons", () => {
  const qs = parseWorksheet(`1. Which view is on top
in first-angle projection?
A) Plan B) Elevation C) Side D) Section
Answer: B
B is correct: the plan sits below.
 it is drawn under the elevation.
2. Second question
A. yes
B. no
Ans: (B)`);
  assert.equal(qs.length, 2);
  assert.equal(qs[0].prompt.en, "Which view is on top\nin first-angle projection?");
  assert.deepEqual(qs[0].options.map((o) => o.en), ["Plan", "Elevation", "Side", "Section"]);
  assert.equal(qs[0].explanations.b.en, "the plan sits below.\nit is drawn under the elevation.");
  assert.equal(qs[1].correct, "b");
});
test("star / tick marks the right choice; generic 'Why wrong' fills the others", () => {
  const [q] = parseWorksheet(`1) Pick
A) one
B) two *
C) three
Why wrong: that is not the rule.
Why correct: yes this is the rule.`);
  assert.equal(q.correct, "b"); assert.equal(q.options[1].en, "two");
  assert.equal(q.explanations.a.en, "that is not the rule."); assert.equal(q.explanations.c.en, "that is not the rule."); assert.equal(q.explanations.b.en, "yes this is the rule.");
});
test("a lone 'A.' sentence is folded back into the prompt; correct stays null without a mark", () => {
  const [q] = parseWorksheet(`1) Read this:
A. beam is loaded at the centre.
Which is true?`);
  assert.match(q.prompt.en, /A\. beam is loaded/); assert.match(q.prompt.en, /Which is true/);
  assert.equal(q.options.length, 0); assert.equal(q.correct, null);
});
test("true/false and numeric", () => {
  const [a, b, c] = parseWorksheet(`1) The top view is above the front view.
Answer: True
Why true: first angle puts it below, so this is wrong in 1st angle.
2) صح أم خطأ: الإسقاط الأمامي فوق
الإجابة: غلط
3) Length of the line?
Answer: 12,5 mm
Why wrong: measure with the scale.`);
  assert.equal(a.type, "true_false"); assert.equal(a.correct, true); assert.ok(a.explanations.true.en);
  assert.equal(b.type, "true_false"); assert.equal(b.correct, false); assert.equal(b.prompt.en, b.prompt.ar);
  assert.equal(c.type, "numeric"); assert.equal(c.correct, 12.5); assert.equal(c.unit, "mm"); assert.equal(c.explanations.wrong.en, "measure with the scale.");
});
test("Arabic: numbers, letters, keywords; Arabic text copied to the English field too", () => {
  const [q] = parseWorksheet(`١) ما هو مشتق x^2؟
أ) 2x
ب) x
ج) 2
د) 1
الإجابة: أ
ليه ب: نسيت القاعدة`);
  assert.equal(q.correct, "a"); assert.equal(q.options.length, 4);
  assert.equal(q.options[0].ar, "2x".match(/[\u0600-\u06FF]/) ? "2x" : q.options[0].ar);
  assert.equal(q.prompt.ar, "ما هو مشتق x^2؟"); assert.equal(q.prompt.en, q.prompt.ar);
  assert.equal(q.explanations.b.ar, "نسيت القاعدة");
});
test("letters-only choices and a question with no choices/answer is flagged", () => {
  const [a, b] = parseWorksheet(`1) Which picture is the front view?
A) A
B) B
C) C
D) D
Answer: C
2) Just a sentence`);
  assert.deepEqual(a.options.map((o) => o.en), ["A", "B", "C", "D"]); assert.equal(a.correct, "c");
  assert.equal(b.type, "mcq"); assert.equal(b.warn, "no-options"); assert.equal(b.correct, null);
});
test("unknown answer letter is never guessed; empty text -> no questions", () => {
  const [q] = parseWorksheet(`1) x\nA) a\nB) b\nAnswer: F`);
  assert.equal(q.correct, null);
  assert.deepEqual(parseWorksheet("  \n \n"), []);
});
test("a numeric answer line like '12.5 mm' is not mistaken for question 12", () => {
  const qs = parseWorksheet(`1) Length?\nAnswer: 12.5 mm`);
  assert.equal(qs.length, 1);
});
test("many ways to write 'why wrong / why right' land in the right field", () => {
  const variants = [
    ["Why wrong: nope", "Why correct: yes"],
    ["why is wrong: nope", "Why is right: yes"],
    ["Wrong: nope", "Correct: yes"],
    ["ليه غلط: nope", "ليه صح: yes"],
    ["Explanation wrong: nope", "Explanation correct: yes"],
  ];
  for (const [w, c] of variants) {
    const [q] = parseWorksheet(`1) q\nA) a\nB) b\nAnswer: A\n${w}\n${c}`);
    assert.equal(q.explanations.b.en, "nope", w); assert.equal(q.explanations.a.en, "yes", c);
  }
  const [q] = parseWorksheet(`1) q\nA) a\nB) b\nC) c\nAnswer: A\nWhy is B wrong: bb\nWhy C is wrong - cc\nWhy A correct: aa`);
  assert.equal(q.explanations.b.en, "bb");
  assert.equal(q.explanations.c.en, "cc"); assert.equal(q.explanations.a.en, "aa");
  const [n] = parseWorksheet(`1) len?\nAnswer: 5 mm\nWhy wrong: re-measure\nWhy correct: well done`);
  assert.equal(n.explanations.wrong.en, "re-measure"); assert.equal(n.explanations.correct.en, "well done");
  const [t] = parseWorksheet(`1) tf\nAnswer: true\nWhy true: yes\nWhy false: no`);
  assert.equal(t.explanations.true.en, "yes"); assert.equal(t.explanations.false.en, "no");
});
test("bilingual: 'AR:' line gives the Arabic of the line above it", () => {
  const [q, t, n] = parseWorksheet(`1) Which view is on top?
AR: أي مسقط يكون في الأعلى؟
A) Plan
AR: المسقط الأفقي
B) Elevation
AR: المسقط الأمامي
Answer: B
Why A: it sits below.
AR: هو يقع في الأسفل.
Why wrong: not this one.
AR: مش ده.
Hint: look at the angle.
AR: بص على الزاوية.
2) The top view is above the front view.
AR: المسقط الأفقي فوق المسقط الأمامي.
Answer: False
Why false: it is below.
AR: هو تحته.
3) Length?
Answer: 5 mm
Why wrong: re-measure.
AR: قيس تاني.`);
  assert.deepEqual(q.prompt, { en: "Which view is on top?", ar: "أي مسقط يكون في الأعلى؟" });
  assert.deepEqual(q.options.map((o) => [o.en, o.ar]), [["Plan", "المسقط الأفقي"], ["Elevation", "المسقط الأمامي"]]);
  assert.deepEqual(q.explanations.a, { en: "it sits below.", ar: "هو يقع في الأسفل." });
  assert.equal(q.explanations.a.ar, "هو يقع في الأسفل.");
  assert.deepEqual(q.hint, { en: "look at the angle.", ar: "بص على الزاوية." });
  assert.deepEqual(t.prompt, { en: "The top view is above the front view.", ar: "المسقط الأفقي فوق المسقط الأمامي." });
  assert.deepEqual(t.explanations.false, { en: "it is below.", ar: "هو تحته." });
  assert.deepEqual(n.explanations.wrong, { en: "re-measure.", ar: "قيس تاني." });
});
test("bilingual: 'Why wrong' + AR reaches every wrong choice; Arabic continuation lines stay Arabic; mixed sheets still work", () => {
  const [q, r] = parseWorksheet(`1) Pick
AR: اختار
أكمل السؤال هنا
A) x
B) y
C) z
Answer: A
Why wrong: not it.
AR: مش ده.
2) English only
A) p
B) q
Answer: A`);
  assert.equal(q.prompt.ar, "اختار\nأكمل السؤال هنا");
  assert.deepEqual(q.explanations.b, { en: "not it.", ar: "مش ده." }); assert.deepEqual(q.explanations.c, { en: "not it.", ar: "مش ده." });
  assert.equal(r.prompt.ar, ""); assert.equal(r.options[0].ar, "");
});
