import type { Drawing } from "./schema";

/** The "Bisect a line" sample you supplied. Powers the live mini viewer on the home page (no sign-in, no database). */
export const sampleDrawing: Drawing = {
  version: 1,
  canvas: { width: 297, height: 210 },
  meta: { title_en: "Bisect a line", title_ar: "تنصيف مستقيم", type: "geometric" },
  steps: [
    { n: 1, title_en: "Draw the line AB", text_en: "Draw AB, 80 mm long.", title_ar: "ارسم المستقيم AB", text_ar: "ارسم AB بطول 80 مم." },
    { n: 2, title_en: "Draw two arcs", text_en: "Compass at A and then B, radius more than half AB.", tip_en: "Keep the same radius for both arcs.", mistake_en: "A radius smaller than half AB: the arcs won't meet." },
  ],
  elements: [
    { id: "ab", step: 1, role: "visible", type: "line", from: [108, 105], to: [188, 105] },
    { id: "A", step: 1, role: "label", type: "point", at: [108, 105], label: "A" },
    { id: "B", step: 1, role: "label", type: "point", at: [188, 105], label: "B" },
    { id: "arcA", step: 2, role: "construction", type: "arc", center: [108, 105], r: 50, start: -60, end: 60 },
    { id: "arcB", step: 2, role: "construction", type: "arc", center: [188, 105], r: 50, start: 120, end: 240 },
  ],
};
