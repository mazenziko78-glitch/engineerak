import type { Metadata, Viewport } from "next";
import { IBM_Plex_Sans, IBM_Plex_Sans_Arabic } from "next/font/google";
import { I18nProvider } from "@/i18n";
import { AuthProvider } from "@/lib/auth";
import { SiteChrome } from "@/components/layout/SiteChrome";
import "./globals.css";

// next/font downloads and self-hosts the files at build time (no request to Google from the visitor).
const latin = IBM_Plex_Sans({ subsets: ["latin"], weight: ["300", "400", "600", "700"], variable: "--font-latin", display: "swap" });
// The Arabic font is not preloaded, so English visitors do not download it. Arabic pages fetch it on first use.
const arabic = IBM_Plex_Sans_Arabic({ subsets: ["arabic"], weight: ["300", "400", "600", "700"], variable: "--font-arabic", display: "swap", preload: false });

const site = process.env.NEXT_PUBLIC_SITE_URL ?? "https://engineerak.pages.dev";
const description = "Learn engineering drawing one step at a time, with interactive sheets, lessons and video playlists.";

export const metadata: Metadata = {
  metadataBase: new URL(site),
  title: { default: "Engineerak | Your engineer, step by step.", template: "%s | Engineerak" },
  description,
  openGraph: { type: "website", siteName: "Engineerak", title: "Engineerak | Your engineer, step by step.", description, images: [{ url: "/og.png", width: 1200, height: 630, alt: "Engineerak" }] },
  twitter: { card: "summary_large_image", title: "Engineerak | Your engineer, step by step.", description, images: ["/og.png"] },
};
const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;

export const viewport: Viewport = { width: "device-width", initialScale: 1 };

/**
 * Runs before first paint so there is no flash: sets language/direction (English by default)
 * and theme (saved choice, else the device preference).
 */
const bootScript = `(function(){try{var d=document.documentElement;var l=localStorage.getItem('ek-locale');if(l!=='ar')l='en';d.lang=l;d.dir=l==='ar'?'rtl':'ltr';var t=localStorage.getItem('ek-theme');if(t!=='dark'&&t!=='light')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';d.dataset.theme=t;}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" dir="ltr" data-theme="light" suppressHydrationWarning className={`${latin.variable} ${arabic.variable}`}>
      <head>
        {supabaseUrl && <link rel="preconnect" href={supabaseUrl} crossOrigin="" />}
        <script dangerouslySetInnerHTML={{ __html: bootScript }} />
        <noscript><style>{`.ek-gate{visibility:visible!important}`}</style></noscript>
      </head>
      <body>
        <I18nProvider>
          <AuthProvider>
            <SiteChrome>{children}</SiteChrome>
          </AuthProvider>
        </I18nProvider>
      </body>
    </html>
  );
}
