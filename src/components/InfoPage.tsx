"use client";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import { useI18n, type MessageKey } from "@/i18n";
import { getPage, useContact, type PageSlug } from "@/lib/contact";
import { buttonClasses } from "./ui/Button";
import { Notice } from "./ui/Field";

// The Markdown renderer (with its math styles) is only fetched for these pages.
const LessonMarkdown = dynamic(() => import("./ui/LessonMarkdown").then((m) => m.LessonMarkdown), { ssr: false });

/** About, Terms, Privacy, Contact. The text comes from Admin > Pages and contact; the built-in text is only a placeholder. */
export function InfoPage({ slug, titleKey, fallbackKey }: { slug: PageSlug; titleKey: MessageKey; fallbackKey: MessageKey }) {
  const { t, locale } = useI18n();
  const contact = useContact();
  const [body, setBody] = useState<string | null>(null);

  useEffect(() => {
    let on = true;
    void getPage(slug).then((p) => {
      if (!on) return;
      const text = locale === "ar" ? p?.body_ar || p?.body_en : p?.body_en || p?.body_ar;
      setBody(text?.trim() ?? "");
    });
    return () => { on = false; };
  }, [slug, locale]);

  const links = [["Instagram", contact.instagram], ["Facebook", contact.facebook], ["TikTok", contact.tiktok]].filter(([, u]) => u);
  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-10">
      <h1 className="border-b-2 border-fg pb-3 text-h2 md:text-h1">{t(titleKey)}</h1>
      {body === null ? <Notice dashed>{t("auth.loading")}</Notice> : <div className="border-2 border-fg bg-bg p-5"><LessonMarkdown text={body || t(fallbackKey)} /></div>}
      {slug === "contact" && (
        <div className="space-y-3">
          {contact.email
            ? <a href={`mailto:${contact.email}`} className={buttonClasses("primary")} dir="ltr">{t("page.contact.email")}: {contact.email}</a>
            : <p className="border-2 border-dashed border-muted p-4 text-muted">{t("page.contact.missing")}</p>}
          {links.length > 0 && (
            <ul className="flex flex-wrap gap-3">{links.map(([name, url]) => (
              <li key={name}><a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-link underline underline-offset-4">{name}</a></li>
            ))}</ul>
          )}
        </div>
      )}
    </div>
  );
}
