import type { ReactNode } from "react";

/** Status chip like the posts: outlined orange, or solid orange with dark text. Uppercase, letter-spaced. */
export function Chip({ variant = "outline", children, className = "" }: { variant?: "outline" | "solid"; children: ReactNode; className?: string }) {
  const v = variant === "solid" ? "border-orange bg-orange text-ink" : "border-orange bg-transparent text-fg";
  return (
    <span className={`inline-flex items-center border-2 px-2 py-0.5 text-small font-semibold uppercase tracking-[0.12em] ${v} ${className}`}>
      {children}
    </span>
  );
}
