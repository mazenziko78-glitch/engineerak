/**
 * Rule-based worksheet parser (NO AI). Turns pasted text into question drafts.
 * Format (all keywords are case-insensitive; English or Arabic):
 *
 *   1) Find the derivative of x^2          <- number + ) or . or -
 *   A) 2x                                  <- choices A B C D (or أ ب ج د), one per line or all on one line
 *   B) x
 *   Answer: A                              <- or put * / ✓ after the right choice
 *   Why B: you forgot the power rule       <- reasons are yours; "Why A:" for the right one
 *   Hint: use d/dx x^n = n x^(n-1)
 *   Solution: ...
 *
 * No choices + "Answer: True/False" (صح/غلط) -> true/false.  No choices + "Answer: 12.5 mm" -> numeric.
 */
export interface Pair { en: string; ar: string }
export interface ImportedQuestion {
  type: "mcq" | "true_false" | "numeric";
  prompt: Pair; hint: Pair; solution: Pair;
  options?: ({ id: string } & Pair)[];
  correct: string | boolean | number | null;
  unit?: string;
  explanations: Record<string, Pair>;
  warn?: string;
}

const AR = /[\u0600-\u06FF]/;
const ID = "abcdefgh";
const AR_LETTERS: Record<string, string> = { "أ": "a", "ا": "a", "ب": "b", "ج": "c", "د": "d", "ه": "e", "و": "f" };
const DIGITS = "٠١٢٣٤٥٦٧٨٩";
const norm = (s: string) => s.replace(/[٠-٩]/g, (d) => String(DIGITS.indexOf(d))).replace(/[\u200e\u200f\u202a-\u202e\ufeff]/g, "").replace(/\u00a0/g, " ");
const letterId = (c: string) => { const x = c.toLowerCase(); return ID.includes(x) && x.length === 1 ? x : AR_LETTERS[c] ?? null; };
const both = (en: string, ar: string): Pair => (ar.trim() ? { en: en.trim(), ar: ar.trim() } : side(en.trim()));
const side = (text: string): Pair => (AR.test(text) ? { en: "", ar: text } : { en: text, ar: "" });

const Q_START = /^\s*(?:q(?:uestion)?\s*|س\s*|سؤال\s*)?(\d{1,3})\s*[.)\-:]\s+(\S.*)$/i;
const OPT = /^\s*[(\[]?([A-Ha-hأابجده])\s*[)\].:\-]\s*(.*)$/;
const ANS = /^\s*(?:answer|ans|correct\s+answer|right\s+answer|الاجابة(?:\s+الصحيحة)?|الإجابة(?:\s+الصحيحة)?|اجابة|الجواب)\s*[:=\-]\s*(.+)$/i;
const WHY_LINE = /^\s*(?:why|explanation|expl|reason|لماذا|ليه|شرح|السبب)(?=[\s:=\-])\s*(.*?)\s*(?:[:=]|\s-\s)\s*(.*)$/i;
const POL_LINE = /^\s*(wrong|incorrect|correct|right|غلط|خطأ|خطا|صح)\s*([A-Ha-hأابجده])?\s*[:=]\s*(.*)$/i;
const WHY2 = /^\s*([A-Ha-hأابجده]|true|false)\s+(?:is\s+)?(wrong|incorrect|correct|right|غلط|خطأ|صح)\s*(?:because)?\s*[:\-]\s*(.*)$/i;
const STOP = new Set(["is", "it", "the", "option", "choice", "answer", "this", "are", "اختيار", "الاختيار", "الإجابة", "الاجابة", "هو", "هي", "يعتبر"]);
/** "Why wrong", "Why B", "Why is B wrong", "Why B is wrong", "ليه غلط ب"... -> "b" | "wrong" | "correct" | "true" | "false" | "" (generic) */
function whyTarget(mid: string): string {
  let pol = "", id = "";
  for (const tok of mid.toLowerCase().split(/\s+/).filter((t) => t && !STOP.has(t))) {
    const t = tok.replace(/^[(\[]|[)\]]$/g, "");
    if (/^(wrong|incorrect|غلط|خطأ|خطا)$/.test(t)) pol = "wrong";
    else if (/^(correct|right|صح|صحيح)$/.test(t)) pol = "correct";
    else if (t === "true" || t === "false") pol = t;
    else if (!id && letterId(t)) id = letterId(t)!;
  }
  return id || pol;
}
const AR_LINE = /^\s*(?:ar|arabic|ع|عربي)\s*[:：]\s*(.*)$/i;
const HINT = /^\s*(?:hint|تلميح)\s*[:=\-]\s*(.*)$/i;
const SOL = /^\s*(?:solution|الحل)\s*[:=\-]\s*(.*)$/i;
const TICK = /(?:\s*(?:\*|✓|✔|\(correct\)|\(صح\)))\s*$|^\s*(?:\*|✓|✔)\s*/;

function parseAnswer(v: string): { kind: "id"; id: string } | { kind: "bool"; v: boolean } | { kind: "num"; v: number; unit: string } | null {
  const s = v.trim();
  const m = s.match(/^[(\[]?([A-Ha-hأابجده])[)\].]?(?:\s|$)/);
  if (m && letterId(m[1])) return { kind: "id", id: letterId(m[1])! };
  if (/^(true|t|yes|صح|صحيح)(?=$|[\s.,،:;!])/i.test(s)) return { kind: "bool", v: true };
  if (/^(false|f|no|غلط|خطأ|خطا)(?=$|[\s.,،:;!])/i.test(s)) return { kind: "bool", v: false };
  const n = s.match(/^([-+]?\d+(?:[.,]\d+)?(?:e[-+]?\d+)?)\s*(\S.*)?$/i);
  if (n) return { kind: "num", v: Number(n[1].replace(",", ".")), unit: (n[2] ?? "").trim() };
  return null;
}

/** "A) 2x B) x C) 2" on one line -> ["2x","x","2"]. Only splits at the NEXT expected letter, so "B) in the text" is safe. */
function splitInline(first: string, from: number): string[] {
  const parts = [first];
  for (let n = from; n < ID.length; n++) {
    const ar = Object.keys(AR_LETTERS).filter((k) => AR_LETTERS[k] === ID[n]).join("");
    const re = new RegExp(`\\s+[(\\[]?[${ID[n]}${ID[n].toUpperCase()}${ar}][)\\].:](?=\\s|\\S)`);
    const last = parts[parts.length - 1], m = last.match(re);
    if (!m || m.index === undefined) break;
    parts[parts.length - 1] = last.slice(0, m.index);
    parts.push(last.slice(m.index + m[0].length));
  }
  return parts;
}

type Block = { kind: "prompt" } | { kind: "opt"; i: number } | { kind: "why"; target: string } | { kind: "hint" } | { kind: "sol" } | null;

export function parseWorksheet(input: string): ImportedQuestion[] {
  const lines = norm(input).split(/\r?\n/);
  type Draft = { prompt: string[]; promptAr: string[]; opts: { text: string; ar: string; tick: boolean }[]; why: Record<string, string[]>; whyAr: Record<string, string[]>; hint: string[]; hintAr: string[]; sol: string[]; solAr: string[]; answer: string | null };
  const drafts: Draft[] = [];
  let d: Draft | null = null, block: Block = null, arMode: boolean = false;
  const fresh = (): Draft => ({ prompt: [], promptAr: [], opts: [], why: {}, whyAr: {}, hint: [], hintAr: [], sol: [], solAr: [], answer: null });

  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    let m: RegExpMatchArray | null;

    // "AR: ..." gives the Arabic version of the line above it (question, choice, reason, hint or solution)
    if (d && block && (m = line.match(AR_LINE))) {
      arMode = true;
      if (block.kind === "prompt") d.promptAr = [m[1]];
      else if (block.kind === "opt") d.opts[block.i].ar = m[1];
      else if (block.kind === "why") d.whyAr[block.target] = [m[1]];
      else if (block.kind === "hint") d.hintAr = [m[1]];
      else d.solAr = [m[1]];
      continue;
    }
    const wasAr: boolean = arMode; arMode = false;

    if (d && (m = line.match(ANS))) { d.answer = m[1].trim(); block = null; continue; }
    if (d && (m = line.match(HINT))) { d.hint = [m[1]]; block = { kind: "hint" }; continue; }
    if (d && (m = line.match(SOL))) { d.sol = [m[1]]; block = { kind: "sol" }; continue; }
    if (d && (m = line.match(WHY_LINE))) { const t = whyTarget(m[1]); (d.why[t] ||= []).push(m[2]); block = { kind: "why", target: t }; continue; }
    if (d && (m = line.match(WHY2))) { const t = whyTarget(`${m[1]} ${m[2]}`); (d.why[t] ||= []).push(m[3]); block = { kind: "why", target: t }; continue; }
    if (d && (m = line.match(POL_LINE))) { const t = whyTarget(`${m[2] ?? ""} ${m[1]}`); (d.why[t] ||= []).push(m[3]); block = { kind: "why", target: t }; continue; }

    // next choice: must be exactly the next letter in order (so "A. beam is ..." in a sentence is not a choice)
    if (d && (m = line.match(OPT)) && letterId(m[1]) === ID[d.opts.length] && !(block?.kind === "why" || block?.kind === "hint" || block?.kind === "sol")) {
      const parts = splitInline(m[2], d.opts.length + 1);
      parts.forEach((p) => { const tick = TICK.test(p); d!.opts.push({ text: p.replace(TICK, "").trim(), ar: "", tick }); });
      block = { kind: "opt", i: d.opts.length - 1 };
      continue;
    }

    if ((m = line.match(Q_START))) { d = fresh(); drafts.push(d); d.prompt = [m[2]]; block = { kind: "prompt" }; continue; }

    // continuation line of whatever came last
    if (!d) continue; // text before the first numbered question (titles, instructions) is ignored
    if (!block || block.kind === "prompt") { (wasAr ? d.promptAr : d.prompt).push(line); block = { kind: "prompt" }; }
    else if (block.kind === "opt") { if (wasAr) d.opts[block.i].ar += " " + line; else d.opts[block.i].text += " " + line; }
    else if (block.kind === "why") (wasAr ? (d.whyAr[block.target] ||= []) : d.why[block.target]).push(line);
    else if (block.kind === "hint") (wasAr ? d.hintAr : d.hint).push(line);
    else (wasAr ? d.solAr : d.sol).push(line);
    arMode = wasAr;
  }

  // a single "A." line is a sentence of the question, not a choice list
  for (const x of drafts) if (x.opts.length === 1 && !x.opts[0].tick) { x.prompt.push(`A. ${x.opts[0].text}`); if (x.opts[0].ar) x.promptAr.push(`A. ${x.opts[0].ar}`); x.opts = []; }

  return drafts.map((x): ImportedQuestion => {
    const prompt = x.prompt.join("\n").trim();
    const parsed = x.answer ? parseAnswer(x.answer) : null;
    const ticked = x.opts.findIndex((o) => o.tick);
    const isMcq = x.opts.length >= 2;
    const q: ImportedQuestion = { type: isMcq ? "mcq" : parsed?.kind === "bool" ? "true_false" : parsed?.kind === "num" ? "numeric" : "mcq", prompt: both(prompt, x.promptAr.join("\n")), hint: both(x.hint.join("\n"), x.hintAr.join("\n")), solution: both(x.sol.join("\n"), x.solAr.join("\n")), correct: null, explanations: {} };
    // the site needs the English field filled: Arabic-only text is copied there too (the student can still read it)
    if (!q.prompt.en) q.prompt.en = q.prompt.ar;

    if (q.type === "mcq") {
      q.options = x.opts.map((o, i) => { const p = both(o.text, o.ar); if (!p.en) p.en = p.ar; return { id: ID[i], ...p }; });
      const id = parsed?.kind === "id" ? parsed.id : ticked >= 0 ? ID[ticked] : null;
      q.correct = id && q.options.some((o) => o.id === id) ? id : null;
      if (!isMcq) q.warn = "no-options";
    } else if (q.type === "true_false") {
      q.correct = parsed?.kind === "bool" ? parsed.v : null;
    } else if (parsed?.kind === "num") {
      q.correct = Number.isFinite(parsed.v) ? parsed.v : null; q.unit = parsed.unit;
    }

    // reasons: "Why B:" -> option b, "Why wrong:" -> every wrong choice that has no reason yet, "Why correct:" -> the right one
    const text = (k: string) => (x.why[k] ? x.why[k].join("\n").trim() : "");
    const textAr = (k: string) => (x.whyAr[k] ? x.whyAr[k].join("\n").trim() : "");
    const put = (id: string, t: string, a = "") => { if (t || a) q.explanations[id] = both(t, a); };
        for (const k of Object.keys(x.why)) {
      if (q.type === "mcq") { if (k.length === 1 && letterId(k)) put(letterId(k)!, text(k), textAr(k)); }
      else if (q.type === "true_false") { if (k === "true" || k === "false") put(k, text(k), textAr(k)); }
      else if (k === "correct" || k === "wrong") put(k, text(k), textAr(k));
    }
    const generic = {
      right: { en: text("correct"), ar: textAr("correct") },
      wrong: { en: text("wrong") || text(""), ar: text("wrong") ? textAr("wrong") : textAr("") },
    };
    if (q.type === "mcq") {
      for (const o of q.options ?? []) {
        if (q.explanations[o.id]) continue;
        if (o.id === q.correct) put(o.id, generic.right.en, generic.right.ar); else put(o.id, generic.wrong.en, generic.wrong.ar);
      }
    } else if (q.type === "true_false") {
      if (q.correct !== null) { const wrongId = q.correct ? "false" : "true"; if (!q.explanations[wrongId]) put(wrongId, generic.wrong.en, generic.wrong.ar); if (!q.explanations[String(q.correct)]) put(String(q.correct), generic.right.en, generic.right.ar); }
    } else {
      if (!q.explanations.wrong) put("wrong", generic.wrong.en, generic.wrong.ar);
      if (!q.explanations.correct) put("correct", generic.right.en, generic.right.ar);
    }
    return q;
  });
}
