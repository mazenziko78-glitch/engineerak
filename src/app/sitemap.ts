import type { MetadataRoute } from "next";

export const dynamic = "force-static";
const site = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://engineerak.pages.dev").replace(/\/$/, "");

// Fixed pages only. Drawings, sheets and lessons are added from the admin panel at runtime (no rebuild),
// so they are found by following links from the library pages.
const paths = ["/", "/soon/", "/contribute/", "/plans/", "/drawings/", "/sheets/", "/lessons/", "/teachers/", "/about/", "/terms/", "/privacy/", "/contact/"];

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return paths.map((p) => ({ url: `${site}${p}`, lastModified: now }));
}
