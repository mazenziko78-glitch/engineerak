import type { ReactNode } from "react";

export function AuthShell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-md px-4 py-10">
      <h1 className="mb-5 border-b-2 border-fg pb-3 text-h2">{title}</h1>
      <div className="space-y-4 border-2 border-fg bg-bg p-5">{children}</div>
    </div>
  );
}
