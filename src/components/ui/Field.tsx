"use client";
import { useId, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react";

const control = "min-h-11 w-full border-2 border-fg bg-bg px-3 text-fg placeholder:text-muted";

interface Extra { label: string; hint?: string; error?: string | null }

/** Wires label, hint and error to the control for screen readers. Errors use the thick orange line, not a new colour. */
function Wrap({ id, label, hint, error, children }: Extra & { id: string; children: ReactNode }) {
  return (
    <div className="space-y-1">
      <label htmlFor={id} className="block font-semibold">{label}</label>
      {children}
      {hint && <p id={`${id}-h`} className="text-small text-muted">{hint}</p>}
      {error && <p id={`${id}-e`} role="alert" className="border-s-4 border-orange ps-2 text-small font-semibold">{error}</p>}
    </div>
  );
}
const describe = (id: string, hint?: string, error?: string | null) =>
  [hint && `${id}-h`, error && `${id}-e`].filter(Boolean).join(" ") || undefined;

export function TextField({ label, hint, error, ...input }: Extra & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <Wrap id={id} label={label} hint={hint} error={error}>
      <input id={id} className={control} aria-invalid={error ? true : undefined} aria-describedby={describe(id, hint, error)} {...input} />
    </Wrap>
  );
}

export function SelectField({ label, hint, error, children, ...select }: Extra & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  return (
    <Wrap id={id} label={label} hint={hint} error={error}>
      <select id={id} className={control} aria-invalid={error ? true : undefined} aria-describedby={describe(id, hint, error)} {...select}>
        {children}
      </select>
    </Wrap>
  );
}

/** Message box in the line language: solid thick border for the message, used for status text. */
export function Notice({ children, dashed = false }: { children: ReactNode; dashed?: boolean }) {
  return (
    <div role="status" className={`border-2 ${dashed ? "border-dashed border-muted" : "border-fg"} bg-bg p-4`}>{children}</div>
  );
}

export function TextAreaField({ label, hint, error, ...area }: Extra & import("react").TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId();
  return (
    <Wrap id={id} label={label} hint={hint} error={error}>
      <textarea id={id} rows={3} className={`${control} py-2`} aria-invalid={error ? true : undefined} aria-describedby={describe(id, hint, error)} {...area} />
    </Wrap>
  );
}
