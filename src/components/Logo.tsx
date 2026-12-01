import type { CSSProperties } from "react";

interface LogoProps {
  /** "mark" = cube only. "full" = cube + ENGINEERAK + Arabic wordmark. */
  variant?: "mark" | "full" | "wordmark";
  /** Force a background context. Omit to follow the current theme. */
  theme?: "light" | "dark";
  /** "stacked" (centred lockup, like the identity board) or "inline" (header). Only for variant="full". */
  layout?: "stacked" | "inline";
  size?: "sm" | "md" | "lg";
  className?: string;
}

const markSize = { sm: "h-8 w-8", md: "h-12 w-12", lg: "h-20 w-20" } as const;
const enSize = { sm: "text-h3", md: "text-h2", lg: "text-h1 md:text-display" } as const;
const arSize = { sm: "text-body", md: "text-h3", lg: "text-h2" } as const;

/** Isometric cube. The orange top face = "the active step". Do not recolour, stretch or add effects. */
export function LogoMark({ theme, className = "" }: { theme?: "light" | "dark"; className?: string }) {
  const tone = theme === "light" ? "text-ink" : theme === "dark" ? "text-paper" : "text-fg";
  return (
    <svg viewBox="0 0 100 100" className={`${tone} ${className}`} aria-hidden="true" focusable="false">
      <g fill="none" stroke="currentColor" strokeWidth="6" strokeLinejoin="round" strokeLinecap="round">
        <polygon points="50,10 84.6,30 84.6,70 50,90 15.4,70 15.4,30" />
        <path d="M50 50 L50 90 M50 50 L84.6 30 M50 50 L15.4 30" />
      </g>
      <polygon
        points="50,10 84.6,30 50,50 15.4,30"
        className="fill-orange"
        stroke="currentColor"
        strokeWidth="6"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Logo({ variant = "full", theme, layout = "stacked", size = "md", className = "" }: LogoProps) {
  const tone = theme === "light" ? "text-ink" : theme === "dark" ? "text-paper" : "text-fg";

  if (variant === "mark") {
    return (
      <span role="img" aria-label="Engineerak" className={`inline-block ${className}`}>
        <LogoMark theme={theme} className={markSize[size]} />
      </span>
    );
  }

  if (variant === "wordmark") {
    return (
      <span className={`inline-flex flex-col items-center gap-1 ${tone} ${className}`}>
        <span dir="ltr" lang="en" style={{ fontWeight: 700 }} className={`wordmark-en uppercase leading-none tracking-[0.08em] ${enSize[size]}`}>ENGINEER<span className="text-orange">AK</span></span>
        <span dir="rtl" lang="ar" style={{ fontWeight: 700 }} className={`leading-tight ${arSize[size]}`}>انجينير<span className="text-orange">ك</span></span>
      </span>
    );
  }
  const inline = layout === "inline";
  const wrapper = inline ? "inline-flex items-center gap-3" : "inline-flex flex-col items-center gap-4";
  const wordStyle: CSSProperties = { fontWeight: 700 };

  return (
    <span className={`${wrapper} ${tone} ${className}`}>
      <LogoMark theme={theme} className={markSize[size]} />
      <span className={`flex ${inline ? "" : "flex-col items-center gap-1"}`}>
        {/* ENGINEER in ink/paper, AK always orange. dir=ltr keeps the Latin word intact inside RTL pages. */}
        <span dir="ltr" lang="en" style={wordStyle} className={`wordmark-en uppercase leading-none tracking-[0.08em] ${enSize[size]}`}>
          ENGINEER<span className="text-orange">AK</span>
        </span>
        {/* Arabic wordmark (no letter-spacing: it would break the joined letters). ك is orange. */}
        {!inline && (
          <span dir="rtl" lang="ar" style={wordStyle} className={`leading-tight ${arSize[size]}`}>
            انجينير<span className="text-orange">ك</span>
          </span>
        )}
      </span>
    </span>
  );
}
