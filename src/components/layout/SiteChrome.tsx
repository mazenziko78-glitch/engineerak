"use client";
import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useI18n } from "@/i18n";
import { useAuth } from "@/lib/auth";
import { fetchSettings, type SiteSettings } from "@/lib/settings";
import { MaintenanceScreen } from "../maintenance/MaintenanceScreen";
import { BottomTabs } from "./BottomTabs";
import { Footer } from "./Footer";
import { Header } from "./Header";

/** Pages that stay reachable during maintenance: the admin panel and the sign-in / password pages. */
const EXEMPT = /^\/(admin|signin|forgot-password|reset-password)(\/|$)/;

function Announcement({ settings }: { settings: SiteSettings }) {
  const { t, locale } = useI18n();
  const text = (locale === "ar" && settings.announcement_text_ar) || settings.announcement_text_en;
  const [hidden, setHidden] = useState(false);
  useEffect(() => { try { setHidden(sessionStorage.getItem("ek-ann") === text); } catch { /* ignore */ } }, [text]);
  if (!settings.announcement_on || !text || hidden) return null;
  const url = settings.announcement_url;
  const body = !url ? text : url.startsWith("/") ? <Link href={url} className="underline underline-offset-4">{text}</Link>
    : /^https?:\/\//.test(url) ? <a href={url} className="underline underline-offset-4" target="_blank" rel="noopener noreferrer">{text}</a> : text;
  return (
    <div className="flex items-center justify-center gap-3 bg-fg px-4 py-1 text-center text-small font-semibold text-bg">
      <span>{body}</span>
      <button type="button" aria-label={t("maint.dismiss")} onClick={() => { try { sessionStorage.setItem("ek-ann", text); } catch { /* ignore */ } setHidden(true); }}
        className="inline-flex h-11 w-11 items-center justify-center">×</button>
    </div>
  );
}

/**
 * Global layout (5.1) plus the maintenance gate. The gate is a UX switch read from site_settings on every full page load
 * (no redeploy). If the settings can't be loaded, the site simply opens normally.
 */
export function SiteChrome({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const pathname = usePathname();
  const { profile, ready: authReady } = useAuth();
  const [settings, setSettings] = useState<SiteSettings | null>(null);
  const [settingsReady, setSettingsReady] = useState(false);

  useEffect(() => {
    let cancel = false;
    const timer = setTimeout(() => { if (!cancel) setSettingsReady(true); }, 2500); // slow network: don't keep people waiting
    void fetchSettings().then((s) => { if (cancel) return; setSettings(s); setSettingsReady(true); clearTimeout(timer); });
    return () => { cancel = true; clearTimeout(timer); };
  }, []);

  const maint = !!settings?.maintenance_on;
  const isAdmin = profile?.role === "admin";
  const blocked = maint && !isAdmin && !EXEMPT.test(pathname);
  // Content is in the page HTML (good for search engines) but hidden until we know whether maintenance applies.
  const visible = settingsReady && (!maint || authReady);

  if (visible && blocked && settings) return <MaintenanceScreen settings={settings} />;

  return (
    <div className={`ek-gate flex min-h-dvh flex-col pb-16 md:pb-0 ${visible ? "" : "invisible"}`}>
      <a href="#main" className="sr-only z-50 border-2 border-fg bg-bg px-4 py-2 focus:not-sr-only focus:absolute focus:start-2 focus:top-2">{t("a11y.skip")}</a>
      {maint && isAdmin && (
        <div className="bg-orange px-4 py-1 text-center text-small font-semibold text-ink">
          {t("maint.adminBar")}{" "}<Link href="/admin/settings/" className="underline underline-offset-4">{t("maint.turnOff")}</Link>
        </div>
      )}
      {settings && <Announcement settings={settings} />}
      <Header />
      <main id="main" className="flex-1">{children}</main>
      <Footer />
      <BottomTabs />
    </div>
  );
}
