"use client";
import { useEffect, useState, type ReactNode } from "react";
import "katex/dist/katex.min.css";

/** Typeset math. KaTeX itself is fetched only when a lesson actually contains math. */
function Tex({ tex, display }: { tex: string; display: boolean }) {
  const [html, setHtml] = useState<string | null>(null);
  useEffect(() => {
    let cancel = false;
    void (async () => {
      const katex = (await import("katex")).default;
      if (!cancel) setHtml(katex.renderToString(tex, { displayMode: display, throwOnError: false }));
    })();
    return () => { cancel = true; };
  }, [tex, display]);
  if (html === null) return <span dir="ltr" className="font-mono">{tex}</span>;
  return <span dir="ltr" className={display ? "block overflow-x-auto py-2" : undefined} dangerouslySetInnerHTML={{ __html: html }} />;
}

const INLINE = /(\*\*[^*]+\*\*|\*[^*\s][^*]*\*|`[^`]+`|\$[^$\n]+\$|\[[^\]]+\]\(https?:\/\/[^)\s]+\))/g;
function inline(text: string): ReactNode[] {
  return text.split(INLINE).map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("`") && part.endsWith("`")) return <code key={i} className="border border-line px-1 font-mono">{part.slice(1, -1)}</code>;
    if (part.startsWith("$") && part.endsWith("$") && part.length > 2) return <Tex key={i} tex={part.slice(1, -1)} display={false} />;
    const link = part.match(/^\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)$/);
    if (link) return <a key={i} href={link[2]} target="_blank" rel="noopener noreferrer" className="text-link underline underline-offset-4">{link[1]}</a>;
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) return <em key={i}>{part.slice(1, -1)}</em>;
    return part;
  });
}

const isBlockStart = (l: string) => /^(#{1,3} |> |\s*([-*]|\d+\.) |\$\$|!\[)/.test(l);

/**
 * Lesson notes: headings, paragraphs, lists, quotes, https images, links, **bold**, *italic*, `code`,
 * and math ($inline$ and $$display$$). No HTML from the database is ever injected (only KaTeX output).
 */
export function LessonMarkdown({ text }: { text: string }) {
  const lines = text.replace(/\r/g, "").split("\n");
  const out: ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }
    const key = out.length;
    if (line.trim().startsWith("$$")) {
      let body = line.trim().slice(2);
      if (body.endsWith("$$") && body.length >= 2) { body = body.slice(0, -2); i++; }
      else { i++; while (i < lines.length && !lines[i].includes("$$")) body += "\n" + lines[i++]; if (i < lines.length) { body += "\n" + lines[i].split("$$")[0]; i++; } }
      out.push(<Tex key={key} tex={body.trim()} display />);
      continue;
    }
    const h = line.match(/^(#{1,3}) (.*)/);
    if (h) { out.push(h[1].length === 1 ? <h2 key={key} className="text-h2">{inline(h[2])}</h2> : <h3 key={key} className="text-h3">{inline(h[2])}</h3>); i++; continue; }
    const img = line.trim().match(/^!\[([^\]]*)\]\((https:\/\/[^)\s]+)\)$/);
    if (img) { out.push(<img key={key} src={img[2]} alt={img[1]} loading="lazy" className="max-h-96 w-auto max-w-full border-2 border-fg bg-bg" />); i++; continue; }
    if (line.startsWith("> ")) {
      const q: string[] = [];
      while (i < lines.length && lines[i].startsWith("> ")) q.push(lines[i++].slice(2));
      out.push(<blockquote key={key} className="border-s-4 border-orange ps-3">{inline(q.join(" "))}</blockquote>);
      continue;
    }
    if (/^\s*([-*]|\d+\.) /.test(line)) {
      const ordered = /^\s*\d+\./.test(line);
      const items: string[] = [];
      while (i < lines.length && /^\s*([-*]|\d+\.) /.test(lines[i])) items.push(lines[i++].replace(/^\s*([-*]|\d+\.) /, ""));
      const Tag = ordered ? "ol" : "ul";
      out.push(<Tag key={key} className={`${ordered ? "list-decimal" : "list-disc"} space-y-1 ps-6`}>{items.map((it, j) => <li key={j}>{inline(it)}</li>)}</Tag>);
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !isBlockStart(lines[i])) para.push(lines[i++]);
    if (!para.length) { para.push(line); i++; }
    out.push(<p key={key}>{inline(para.join(" "))}</p>);
  }
  return <div className="space-y-4">{out}</div>;
}
