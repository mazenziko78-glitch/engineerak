"use client";
import { useI18n } from "@/i18n";
import type { SiteSettings } from "@/lib/settings";
import { useContact } from "@/lib/contact";
import { Logo } from "../Logo";
import { LangSwitch } from "../layout/LangSwitch";

/**
 * "Still drafting." Always dark (the data-theme wrapper), blue grid, the logo cube in dashed construction lines
 * with one solid edge drawn in a loop. No navigation and no login prompt.
 */
export function MaintenanceScreen({ settings }: { settings: SiteSettings }) {
  const { t, locale } = useI18n();
  const contact = useContact();
  const pick = (en: string, ar: string) => (locale === "ar" && ar ? ar : en);
  const eta = settings.maintenance_eta && new Date(settings.maintenance_eta) > new Date()
    ? new Date(settings.maintenance_eta).toLocaleString(locale === "ar" ? "ar-EG" : "en-GB", { weekday: "long", day: "numeric", month: "long", hour: "numeric", minute: "2-digit" })
    : null;
  const links = [["Instagram", contact.instagram], ["Facebook", contact.facebook], ["TikTok", contact.tiktok]].filter(([, u]) => u);

  return (
    <div data-theme="dark" className="ek-grid fixed inset-0 z-50 overflow-y-auto text-fg">
      <div className="absolute end-4 top-4"><LangSwitch /></div>
      <main className="mx-auto flex min-h-full max-w-xl flex-col items-center justify-center gap-6 px-6 py-16 text-center">
        <svg viewBox="0 0 100 100" className="h-40 w-40" aria-hidden="true" focusable="false">
          <g fill="none" strokeLinejoin="round" className="stroke-muted" strokeWidth="2.5" strokeDasharray="5 4">
            <polygon points="50,10 84.6,30 84.6,70 50,90 15.4,70 15.4,30" />
            <path d="M50 50 L50 90 M50 50 L84.6 30 M50 50 L15.4 30" />
            <polygon points="50,10 84.6,30 50,50 15.4,30" />
          </g>
          <path d="M50 10 L84.6 30" fill="none" pathLength={1} className="ek-loop stroke-orange" strokeWidth="6" strokeLinecap="round" />
        </svg>
        <h1 className="text-h1 md:text-display">{pick(settings.maintenance_title_en, settings.maintenance_title_ar)}</h1>
        <p className="max-w-md text-h3 text-muted">{pick(settings.maintenance_message_en, settings.maintenance_message_ar)}</p>
        {eta && <p className="border-2 border-dashed border-muted px-4 py-2 font-semibold">{t("maint.back", { time: eta })}</p>}
        <Logo variant="wordmark" theme="dark" size="md" className="mt-4" />
        <p className="text-small text-muted" dir="ltr">
          {links.length ? links.map(([name, url], i) => (
            <span key={name}>{i > 0 && " · "}<a href={url} className="underline underline-offset-4" target="_blank" rel="noopener noreferrer">{name}</a></span>
          )) : contact.handle}
        </p>
      </main>
    </div>
  );
}
