import { paths } from "@/lib/meta";
import { href, langs } from "@/lib/routes";
import { publicApartments } from "@/lib/server/apartments";
import { siteUrl } from "@/lib/site";

export const dynamic = "force-dynamic";

const absolute = (lang, path) => new URL(href(lang, path), siteUrl).href;

export default async function sitemap() {
  const apartments = await publicApartments();
  return [...Object.values(paths), ...apartments.map((a) => `/appartements/${a.slug}`)].flatMap((path) =>
    langs.map((lang) => ({
      url: absolute(lang, path),
      alternates: { languages: Object.fromEntries(langs.map((l) => [l, absolute(l, path)])) },
    })),
  );
}
