"use client";
import { useI18n, type MessageKey } from "@/i18n";
import { social } from "@/lib/nav";
import { buttonClasses } from "./ui/Button";
import { Markdown } from "./ui/Markdown";

/** About, Terms, Privacy, Contact. The real legal text is a [PLACEHOLDER] to be supplied by the owner. */
export function InfoPage({ titleKey, bodyKey, contact = false }: { titleKey: MessageKey; bodyKey: MessageKey; contact?: boolean }) {
  const { t } = useI18n();
  return (
    <div className="mx-auto max-w-2xl space-y-6 px-4 py-10">
      <h1 className="border-b-2 border-fg pb-3 text-h2 md:text-h1">{t(titleKey)}</h1>
      <div className="border-2 border-fg bg-bg p-5"><Markdown text={t(bodyKey)} /></div>
      {contact && (social.contactEmail
        ? <a href={`mailto:${social.contactEmail}`} className={buttonClasses("primary")}>{t("page.contact.email")}</a>
        : <p className="border-2 border-dashed border-muted p-4 text-muted">{t("page.contact.missing")}</p>)}
    </div>
  );
}
