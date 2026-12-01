import { z } from "zod";

/**
 * Drawing JSON format (section 7). Units are millimetres on the paper, origin top-left, x right, y down.
 * One renderer (DrawingSvg) turns any valid drawing into SVG. This file is the single source of truth:
 * the TypeScript types are inferred from the Zod schema, and validateDrawing() adds the cross-checks.
 */
const pt = z.tuple([z.number(), z.number()]);
export const roles = ["visible", "hidden", "center", "construction", "dimension", "hatch", "label"] as const;
const role = z.enum(roles);
const base = { id: z.string().min(1), step: z.number().int().min(1), role };

const element = z.discriminatedUnion("type", [
  z.object({ ...base, type: z.literal("line"), from: pt, to: pt }),
  z.object({ ...base, type: z.literal("polyline"), points: z.array(pt).min(2) }),
  z.object({ ...base, type: z.literal("polygon"), points: z.array(pt).min(3) }),
  z.object({ ...base, type: z.literal("circle"), center: pt, r: z.number().positive() }),
  // Angles in degrees; 0 = +x, increasing clockwise on screen (y points down).
  z.object({ ...base, type: z.literal("arc"), center: pt, r: z.number().positive(), start: z.number(), end: z.number() }),
  z.object({ ...base, type: z.literal("ellipse"), center: pt, rx: z.number().positive(), ry: z.number().positive(), rotation: z.number().optional() }),
  z.object({ ...base, type: z.literal("point"), at: pt, label: z.string().optional() }),
  z.object({ ...base, type: z.literal("text"), at: pt, text: z.string(), size: z.number().positive().optional() }),
  z.object({ ...base, type: z.literal("dimension"), from: pt, to: pt, offset: z.number(), text: z.string().optional() }),
  z.object({ ...base, type: z.literal("hatch"), boundary: z.array(pt).min(3), angle: z.number().optional(), spacing: z.number().positive().optional() }),
]);

const step = z.object({
  n: z.number().int().min(1),
  title_en: z.string().min(1),
  text_en: z.string().optional(),
  title_ar: z.string().optional(),
  text_ar: z.string().optional(),
  tip_en: z.string().optional(),
  tip_ar: z.string().optional(),
  mistake_en: z.string().optional(),
  mistake_ar: z.string().optional(),
  /** Optional: second in the YouTube video where this step starts. */
  video_t: z.number().int().min(0).optional(),
});

const view = z.object({
  id: z.string().min(1),
  label_en: z.string(),
  label_ar: z.string().optional(),
  at: pt,
  element_ids: z.array(z.string()).min(1),
});

export const drawingSchema = z.object({
  version: z.literal(1),
  canvas: z.object({ width: z.number().positive(), height: z.number().positive() }),
  meta: z.object({ title_en: z.string(), title_ar: z.string().optional(), type: z.string(), youtube_id: z.string().optional() }),
  steps: z.array(step).min(1),
  elements: z.array(element).min(1),
  views: z.array(view).optional(),
});

export type Drawing = z.infer<typeof drawingSchema>;
export type DrawingElement = Drawing["elements"][number];
export type DrawingStep = Drawing["steps"][number];
export type Role = (typeof roles)[number];
export type Pt = [number, number];

export interface DrawingIssue { path: string; message: string }
export type ValidationResult = { ok: true; data: Drawing } | { ok: false; errors: DrawingIssue[] };

const formatPath = (p: (string | number)[]) =>
  p.reduce<string>((acc, k) => (typeof k === "number" ? `${acc}[${k}]` : acc ? `${acc}.${k}` : String(k)), "") || "(root)";

/** Validates unknown JSON. Rejects: steps without elements, elements pointing to a missing step, unknown roles/types, coordinates outside the canvas. */
export function validateDrawing(input: unknown): ValidationResult {
  const parsed = drawingSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, errors: parsed.error.issues.map((i) => ({ path: formatPath(i.path), message: i.message })) };
  }
  const d = parsed.data;
  const errors: DrawingIssue[] = [];
  const stepNumbers = new Set<number>();

  d.steps.forEach((s, i) => {
    if (stepNumbers.has(s.n)) errors.push({ path: `steps[${i}].n`, message: `Step number ${s.n} is used twice.` });
    stepNumbers.add(s.n);
  });
  const sorted = [...stepNumbers].sort((a, b) => a - b);
  sorted.forEach((n, i) => {
    if (n !== i + 1) errors.push({ path: "steps", message: `Steps must be numbered 1, 2, 3... without gaps (found ${n} where ${i + 1} was expected).` });
  });

  const ids = new Set<string>();
  const used = new Set<number>();
  d.elements.forEach((el, i) => {
    if (ids.has(el.id)) errors.push({ path: `elements[${i}].id`, message: `Element id "${el.id}" is used twice.` });
    ids.add(el.id);
    used.add(el.step);
    if (!stepNumbers.has(el.step)) errors.push({ path: `elements[${i}].step`, message: `Element "${el.id}" points to step ${el.step}, which doesn't exist.` });
    for (const [x, y] of elementPoints(el)) {
      if (x < -0.001 || y < -0.001 || x > d.canvas.width + 0.001 || y > d.canvas.height + 0.001) {
        errors.push({ path: `elements[${i}]`, message: `Element "${el.id}" goes outside the ${d.canvas.width} x ${d.canvas.height} mm canvas (point ${round(x)}, ${round(y)}).` });
        break;
      }
    }
  });
  d.steps.forEach((s, i) => {
    if (!used.has(s.n)) errors.push({ path: `steps[${i}]`, message: `Step ${s.n} has no elements.` });
  });
  d.views?.forEach((v, i) => v.element_ids.forEach((id) => {
    if (!ids.has(id)) errors.push({ path: `views[${i}].element_ids`, message: `View "${v.id}" lists "${id}", which doesn't exist.` });
  }));

  return errors.length ? { ok: false, errors } : { ok: true, data: d };
}

const round = (n: number) => Math.round(n * 100) / 100;

// ---- geometry used by both the validator and the renderer (kept here to avoid circular imports) ----
const rad = (d: number) => (d * Math.PI) / 180;
export const arcPoint = (c: Pt, r: number, deg: number): Pt => [c[0] + r * Math.cos(rad(deg)), c[1] + r * Math.sin(rad(deg))];
/** Sweep in degrees, clockwise on screen, in (0, 360]. start === end means no arc at all. */
export const arcSweep = (start: number, end: number) => {
  const d = (((end - start) % 360) + 360) % 360;
  return d === 0 && start !== end ? 360 : d;
};
export function arcExtremes(c: Pt, r: number, start: number, end: number): Pt[] {
  const sweep = arcSweep(start, end);
  const angles = [start, start + sweep];
  for (let a = Math.ceil(start / 90) * 90; a <= start + sweep; a += 90) angles.push(a);
  return angles.map((a) => arcPoint(c, r, a));
}
export function dimensionGeometry(el: { from: Pt; to: Pt; offset: number; text?: string }) {
  const dx = el.to[0] - el.from[0];
  const dy = el.to[1] - el.from[1];
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len, uy = dy / len;
  const nx = -uy, ny = ux;
  const sign = el.offset >= 0 ? 1 : -1;
  const p1: Pt = [el.from[0] + nx * el.offset, el.from[1] + ny * el.offset];
  const p2: Pt = [el.to[0] + nx * el.offset, el.to[1] + ny * el.offset];
  const over = 1.5 * sign;
  const arrow = (tip: Pt, dir: 1 | -1): Pt[] => {
    const bx = tip[0] + ux * 2.5 * dir, by = tip[1] + uy * 2.5 * dir;
    return [tip, [bx + nx * 0.9, by + ny * 0.9], [bx - nx * 0.9, by - ny * 0.9]];
  };
  let angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  if (angle > 90 || angle < -90) angle += 180; // keep the text upright
  return {
    p1, p2,
    ext1: [el.from, [p1[0] + nx * over, p1[1] + ny * over]] as Pt[],
    ext2: [el.to, [p2[0] + nx * over, p2[1] + ny * over]] as Pt[],
    arrows: [arrow(p1, 1), arrow(p2, -1)],
    mid: [(p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2] as Pt,
    angle,
    text: el.text ?? String(round(len)),
  };
}
export function elementPoints(el: DrawingElement): Pt[] {
  switch (el.type) {
    case "line": return [el.from, el.to];
    case "polyline": case "polygon": return el.points;
    case "circle": return [[el.center[0] - el.r, el.center[1] - el.r], [el.center[0] + el.r, el.center[1] + el.r]];
    case "arc": return arcExtremes(el.center, el.r, el.start, el.end);
    case "ellipse": {
      const rx = el.rotation ? Math.max(el.rx, el.ry) : el.rx;
      const ry = el.rotation ? Math.max(el.rx, el.ry) : el.ry;
      return [[el.center[0] - rx, el.center[1] - ry], [el.center[0] + rx, el.center[1] + ry]];
    }
    case "point": case "text": return [el.at];
    case "dimension": { const g = dimensionGeometry(el); return [el.from, el.to, g.p1, g.p2]; }
    case "hatch": return el.boundary;
  }
}
