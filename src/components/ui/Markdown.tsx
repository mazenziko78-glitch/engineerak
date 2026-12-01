import type { ReactNode } from "react";

/**
 * Small, safe Markdown: paragraphs, "- " lists, **bold**, *italic*, `code`, and $math$ shown in a mono style.
 * (Full typeset math arrives with Lessons so this page stays light.) No HTML is ever injected.
 */
function inline(text: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|\$[^$]+\$)/g).map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("`") && part.endsWith("`")) return <code key={i} className="border border-line px-1 font-mono">{part.slice(1, -1)}</code>;
    if (part.startsWith("$") && part.endsWith("$") && part.length > 2) return <span key={i} dir="ltr" className="font-mono italic">{part.slice(1, -1)}</span>;
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) return <em key={i}>{part.slice(1, -1)}</em>;
    return part;
  });
}

export function Markdown({ text }: { text: string }) {
  const blocks = text.trim().split(/\n{2,}/);
  return (
    <div className="space-y-3">
      {blocks.map((b, i) => {
        const lines = b.split("\n");
        if (lines.every((l) => /^\s*[-*] /.test(l))) {
          return <ul key={i} className="list-disc space-y-1 ps-5">{lines.map((l, j) => <li key={j}>{inline(l.replace(/^\s*[-*] /, ""))}</li>)}</ul>;
        }
        return <p key={i}>{inline(b.replace(/\n/g, " "))}</p>;
      })}
    </div>
  );
}
