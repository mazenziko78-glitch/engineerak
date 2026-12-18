"use client";
import { useEffect, useState, type ReactNode } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useI18n } from "@/i18n";
import { useAuth } from "@/lib/auth";
import { fetchSettings, type SiteSettings } from "@/lib/settings";
import { MaintenanceScreen } from "../maintenance/MaintenanceScreen";
import { TutorLoader } from "../tutor/TutorLoader";
import { BottomTabs } from "./BottomTabs";
import { Footer } from "./Footer";
import { Header } from "./Header";
import { LangSwitch } from "./LangSwitch";
import { ThemeSwitch } from "./ThemeSwitch";

// Loaded only when the pre-launch lock needs it, so normal pages stay light.
const SoonView = dynamic(() => import("../soon/SoonView").then((m) => m.SoonView), { ssr: false });

/** Pages that stay reachable while the site is locked: the admin panel and the sign-in / password pages (so an admin can get in). */
const EXEMPT = /^\/(admin|signin|forgot-password|reset-password)(\/|$)/;
const ON_SOON = /^\/soon(\/|$)/;
/** Pages a signed-in person without a phone number may still open (the number page itself, sign-in, and plain information pages). */
const PHONE_EXEMPT = /^\/(phone|signin|signup|forgot-password|reset-password|soon|about|terms|privacy|contact)(\/|$)/;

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
 * Global layout (5.1) plus the two site-wide switches, both read from site_settings on every full page load (no redeploy):
 *  - Maintenance mode: everyone except admins sees "Still drafting."
 *  - Pre-launch mode: everyone except admins can only open the Coming soon page.
 * If the settings can't be loaded, the site simply opens normally.
 */
export function SiteChrome({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const pathname = usePathname();
  const router = useRouter();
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
  const soon = !!settings?.soon_only;
  const isAdmin = profile?.role === "admin";
  const exempt = EXEMPT.test(pathname);
  const blockedMaint = maint && !isAdmin && !exempt;
  const locked = soon && !isAdmin && !exempt; // visitors may only see /soon/
  const onSoon = ON_SOON.test(pathname);
  // Content is in the page HTML (good for search engines) but stays hidden until we know whether a lock applies.
  const visible = settingsReady && ((!maint && !soon) || authReady);

  // Phone number is required: anyone signed in without one (older accounts, Google sign-ups) is asked for it first. Admins are not blocked.
  const needsPhone = authReady && !!profile && profile.role !== "admin" && !profile.phone;
  const phoneBlocked = needsPhone && !PHONE_EXEMPT.test(pathname) && !locked && !blockedMaint;
  useEffect(() => { if (phoneBlocked) router.replace(`/phone/?next=${encodeURIComponent(pathname)}`); }, [phoneBlocked, pathname, router]);

  // Pre-launch lock: any other address is replaced by /soon/.
  useEffect(() => { if (visible && !blockedMaint && locked && !onSoon) router.replace("/soon/"); }, [visible, blockedMaint, locked, onSoon, router]);

  if (visible && blockedMaint && settings) return <MaintenanceScreen settings={settings} />;

  if (visible && locked) {
    return (
      <div className="ek-gate min-h-dvh">
        <div className="flex justify-end gap-2 p-3"><LangSwitch /><ThemeSwitch /></div>
        <main id="main">{onSoon ? children : <SoonView />}</main>
      </div>
    );
  }

  return (
    <div className={`ek-gate flex min-h-dvh flex-col pb-16 md:pb-0 ${visible && !phoneBlocked ? "" : "invisible"}`}>
      <a href="#main" className="sr-only z-50 border-2 border-fg bg-bg px-4 py-2 focus:not-sr-only focus:absolute focus:start-2 focus:top-2">{t("a11y.skip")}</a>
      {maint && isAdmin && (
        <div className="bg-orange px-4 py-1 text-center text-small font-semibold text-ink">
          {t("maint.adminBar")}{" "}<Link href="/admin/settings/" className="underline underline-offset-4">{t("maint.turnOff")}</Link>
        </div>
      )}
      {soon && isAdmin && (
        <div className="bg-orange px-4 py-1 text-center text-small font-semibold text-ink">
          {t("maint.soonBar")}{" "}<Link href="/admin/settings/" className="underline underline-offset-4">{t("maint.turnOff")}</Link>
        </div>
      )}
      {settings && <Announcement settings={settings} />}
      <Header />
      <main id="main" className="flex-1">{children}</main>
      <Footer />
      <BottomTabs />
      <TutorLoader />
    </div>
  );
}
