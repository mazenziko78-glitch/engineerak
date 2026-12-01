import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "primary" | "secondary";

/** 44 px minimum touch target, 2 px border, square corners. Primary = orange fill with ink text (AA contrast). */
export function buttonClasses(variant: Variant = "primary", extra = "") {
  const base =
    "inline-flex min-h-11 items-center justify-center gap-2 border-2 border-fg px-5 py-2 font-semibold transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-40";
  const v =
    variant === "primary"
      ? "bg-orange text-ink hover:bg-fg hover:text-bg"
      : "bg-transparent text-fg hover:bg-fg hover:text-bg";
  return `${base} ${v} ${extra}`;
}

export function Button({ variant = "primary", className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button type="button" className={buttonClasses(variant, className)} {...props} />;
}

export function ButtonLink({ href, variant = "primary", className = "", children }: { href: string; variant?: Variant; className?: string; children: ReactNode }) {
  return (
    <Link href={href} className={buttonClasses(variant, className)}>
      {children}
    </Link>
  );
}
