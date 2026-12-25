import { paths } from "@/lib/meta";
import { href, langs } from "@/lib/routes";
import { siteUrl } from "@/lib/site";

const absolute = (lang, path) => new URL(href(lang, path), siteUrl).href;

export default function sitemap() {
  return Object.values(paths).flatMap((path) =>
    langs.map((lang) => ({
      url: absolute(lang, path),
      alternates: { languages: Object.fromEntries(langs.map((l) => [l, absolute(l, path)])) },
    })),
  );
}
