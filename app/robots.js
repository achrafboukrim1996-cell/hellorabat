import { siteUrl } from "@/lib/site";

export default function robots() {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/gestion", "/r/"] }, sitemap: new URL("/sitemap.xml", siteUrl).href };
}
