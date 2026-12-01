"use client";
import { useId } from "react";
import type { Locale } from "@/i18n";
import { arcPath, boxToViewBox, f, fitBox, hatchPath } from "@/lib/drawing/geometry";
import { dimensionGeometry, type Drawing, type DrawingElement, type Role } from "@/lib/drawing/schema";

/** Line weights in mm on the paper (section 7). */
const WIDTH: Record<Role, number> = { visible: 0.7, hidden: 0.35, center: 0.25, construction: 0.18, dimension: 0.18, hatch: 0.18, label: 0.18 };
const DASH: Partial<Record<Role, string>> = { hidden: "3 1.5", center: "8 1.5 1.5 1.5" };

interface Props {
  drawing: Drawing;
  /** 1-based current step (used when mode = "steps") */
  step: number;
  /** steps: past in ink, current in orange, future hidden. final: everything in ink (thumbnails, compare, print). */
  mode?: "steps" | "final";
  showConstruction?: boolean;
  showDimensions?: boolean;
  /** Multiplies line weights so thin lines stay visible when the drawing is shown small. */
  weight?: number;
  animate?: boolean;
  locale?: Locale;
  viewBox?: string;
  className?: string;
  label?: string;
}

/** The single renderer: any valid drawing JSON in, crisp SVG out. Colours come from tokens (stroke-fg / stroke-orange). */
export function DrawingSvg({ drawing, step, mode = "steps", showConstruction = true, showDimensions = true, weight = 1, animate = false, locale = "en", viewBox, className = "", label }: Props) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const vb = viewBox ?? boxToViewBox(fitBox(drawing));

  const shown = drawing.elements.filter((el) => {
    if (mode === "steps" && el.step > step) return false;
    if (!showConstruction && el.role === "construction") return false;
    if (!showDimensions && (el.role === "dimension" || el.type === "dimension")) return false;
    return true;
  });
  const hatches = shown.filter((e): e is Extract<DrawingElement, { type: "hatch" }> => e.type === "hatch");
  const shownIds = new Set(shown.map((e) => e.id));

  function draw(el: DrawingElement) {
    const current = mode === "steps" && el.step === step;
    const stroke = current ? "stroke-orange" : "stroke-fg";
    const fill = current ? "fill-orange" : "fill-fg";
    const w = f(WIDTH[el.role] * weight * (current ? 1.4 : 1));
    const anim = animate && current && (el.role === "visible" || el.role === "construction");
    const line = { fill: "none", strokeWidth: w, strokeDasharray: DASH[el.role], strokeLinecap: "round" as const, strokeLinejoin: "round" as const, className: `${stroke}${anim ? " ek-draw" : ""}`, pathLength: anim ? 1 : undefined };
    const key = `${el.id}${current ? "-c" : ""}`;
    const pts = (p: [number, number][]) => p.map(([x, y]) => `${f(x)},${f(y)}`).join(" ");

    switch (el.type) {
      case "line": return <path key={key} d={`M${f(el.from[0])} ${f(el.from[1])}L${f(el.to[0])} ${f(el.to[1])}`} {...line} />;
      case "polyline": return <polyline key={key} points={pts(el.points)} {...line} />;
      case "polygon": return <polygon key={key} points={pts(el.points)} {...line} />;
      case "circle": return <circle key={key} cx={el.center[0]} cy={el.center[1]} r={el.r} {...line} />;
      case "arc": return <path key={key} d={arcPath(el.center, el.r, el.start, el.end)} {...line} />;
      case "ellipse": return <ellipse key={key} cx={el.center[0]} cy={el.center[1]} rx={el.rx} ry={el.ry} transform={el.rotation ? `rotate(${el.rotation} ${el.center[0]} ${el.center[1]})` : undefined} {...line} />;
      case "point":
        return (
          <g key={key}>
            <circle cx={el.at[0]} cy={el.at[1]} r={f(0.9 * weight)} className={fill} />
            {el.label && <text x={el.at[0] + 2} y={el.at[1] - 2} fontSize={5} fontWeight={600} className={fill}>{el.label}</text>}
          </g>
        );
      case "text": return <text key={key} x={el.at[0]} y={el.at[1]} fontSize={el.size ?? 5} fontWeight={600} className={fill}>{el.text}</text>;
      case "dimension": {
        const g = dimensionGeometry(el);
        const seg = (a: [number, number], b: [number, number]) => `M${f(a[0])} ${f(a[1])}L${f(b[0])} ${f(b[1])}`;
        return (
          <g key={key}>
            <path d={`${seg(g.p1, g.p2)}${seg(g.ext1[0], g.ext1[1])}${seg(g.ext2[0], g.ext2[1])}`} fill="none" strokeWidth={w} className={stroke} />
            {g.arrows.map((a, i) => <polygon key={i} points={pts(a)} className={fill} />)}
            <text transform={`translate(${f(g.mid[0])} ${f(g.mid[1])}) rotate(${f(g.angle)})`} y={-1.2} fontSize={3.5} textAnchor="middle" className={fill}>{g.text}</text>
          </g>
        );
      }
      case "hatch": return <path key={key} d={hatchPath(el.boundary, el.angle ?? 45, el.spacing ?? 2)} clipPath={`url(#${uid}-h-${el.id})`} {...line} />;
    }
  }

  return (
    <svg viewBox={vb} className={className} role="img" aria-label={label} preserveAspectRatio="xMidYMid meet">
      <defs>
        {hatches.map((h) => (
          <clipPath key={h.id} id={`${uid}-h-${h.id}`}>
            <polygon points={h.boundary.map(([x, y]) => `${f(x)},${f(y)}`).join(" ")} />
          </clipPath>
        ))}
      </defs>
      {shown.map(draw)}
      {drawing.views?.filter((v) => v.element_ids.some((id) => shownIds.has(id))).map((v) => (
        <text key={v.id} x={v.at[0]} y={v.at[1]} fontSize={4.5} fontWeight={700} className="fill-muted">
          {locale === "ar" && v.label_ar ? v.label_ar : v.label_en}
        </text>
      ))}
    </svg>
  );
}
