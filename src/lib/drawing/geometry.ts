import { arcPoint, arcSweep, elementPoints, type Drawing, type Pt } from "./schema";

export const f = (n: number) => Number(n.toFixed(3));

/** SVG path for an arc. Angles in degrees, clockwise on screen. A sweep of 360 draws a full circle. */
export function arcPath(c: Pt, r: number, start: number, end: number): string {
  const sweep = arcSweep(start, end);
  const a = arcPoint(c, r, start);
  if (sweep >= 359.999) {
    const b = arcPoint(c, r, start + 180);
    return `M${f(a[0])} ${f(a[1])}A${r} ${r} 0 1 1 ${f(b[0])} ${f(b[1])}A${r} ${r} 0 1 1 ${f(a[0])} ${f(a[1])}`;
  }
  const b = arcPoint(c, r, start + sweep);
  return `M${f(a[0])} ${f(a[1])}A${r} ${r} 0 ${sweep > 180 ? 1 : 0} 1 ${f(b[0])} ${f(b[1])}`;
}

/** Parallel lines at `angle` degrees covering the boundary's box. Clip them to the boundary polygon when drawing. */
export function hatchPath(boundary: Pt[], angle: number, spacing: number): string {
  const xs = boundary.map((p) => p[0]), ys = boundary.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
  const cx = (minX + maxX) / 2, cy = (minY + maxY) / 2;
  const R = Math.hypot(maxX - minX, maxY - minY) / 2 + 1;
  const a = (angle * Math.PI) / 180;
  const dx = Math.cos(a), dy = Math.sin(a), nx = -dy, ny = dx;
  const step = Math.max(spacing, 0.5);
  let d = "";
  for (let s = -R; s <= R; s += step) {
    const px = cx + nx * s, py = cy + ny * s;
    d += `M${f(px - dx * R)} ${f(py - dy * R)}L${f(px + dx * R)} ${f(py + dy * R)}`;
  }
  return d;
}

export interface Box { x: number; y: number; w: number; h: number }

/** Box around everything the drawing will ever show, so "Fit" never jumps between steps. */
export function fitBox(drawing: Drawing, pad = 10): Box {
  const pts = drawing.elements.flatMap(elementPoints);
  if (!pts.length) return { x: 0, y: 0, w: drawing.canvas.width, h: drawing.canvas.height };
  let minX = Math.min(...pts.map((p) => p[0])) - pad, maxX = Math.max(...pts.map((p) => p[0])) + pad;
  let minY = Math.min(...pts.map((p) => p[1])) - pad, maxY = Math.max(...pts.map((p) => p[1])) + pad;
  const MIN = 40; // tiny drawings still get a comfortable frame
  if (maxX - minX < MIN) { const c = (minX + maxX) / 2; minX = c - MIN / 2; maxX = c + MIN / 2; }
  if (maxY - minY < MIN) { const c = (minY + maxY) / 2; minY = c - MIN / 2; maxY = c + MIN / 2; }
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}
export const boxToViewBox = (b: Box) => `${f(b.x)} ${f(b.y)} ${f(b.w)} ${f(b.h)}`;
