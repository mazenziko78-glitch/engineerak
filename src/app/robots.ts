import type { MetadataRoute } from "next";

export const dynamic = "force-static";
const site = (process.env.NEXT_PUBLIC_SITE_URL ?? "https://engineerak.pages.dev").replace(/\/$/, "");

// Private and utility pages stay out of search results.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/admin/", "/brand/", "/dashboard/", "/profile/", "/request/", "/signin/", "/signup/", "/forgot-password/", "/reset-password/"] }],
    sitemap: `${site}/sitemap.xml`,
  };
}
