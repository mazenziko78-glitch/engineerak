"use client";
import { useEffect } from "react";
import Script from "next/script";
import { usePathname } from "next/navigation";
import { setTutorVisible } from "@/lib/tutor";

/** Pages where the floating launcher stays hidden (admin tools). The in-page buttons still work everywhere else. */
const HIDDEN = /^\/(admin|phone|signin|signup|forgot-password|reset-password)(\/|$)/;

/**
 * Loads the AI tutor once for the whole site. Mounted inside SiteChrome's normal layout only, so it never
 * appears on the Coming soon page or the maintenance screen.
 */
export function TutorLoader() {
  const pathname = usePathname();
  useEffect(() => {
    setTutorVisible(!HIDDEN.test(pathname));
    return () => setTutorVisible(false); // unmounted (a lock switched on): hide it
  }, [pathname]);
  return <Script src="/tutor/engineerak-tutor.js" strategy="lazyOnload" data-endpoint="/api/tutor" data-daily-limit="10" />;
}
