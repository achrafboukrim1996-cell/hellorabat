import { getDict } from "./i18n";
import { href, langs } from "./routes";
import { site, siteUrl } from "./site";

export const paths = { home: "/", apartment: "/appartement", contact: "/contact", credits: "/credits" };

export const viewport = { width: "device-width", initialScale: 1, themeColor: "#ffffff" };

export function pageMeta(lang, page) {
  const t = getDict(lang);
  const { title, description } = t.meta[page];
  const path = paths[page];
  const full = title.includes(site.name) ? title : `${title} | ${site.name}`;
  const image =
    page === "apartment"
      ? { url: "/images/partage/appartement.jpg", width: 1200, height: 630, alt: t.photos.sejourJour }
      : { url: `/images/partage/${lang}.jpg`, width: 1200, height: 630, alt: t.hero.alt };

  return {
    metadataBase: new URL(siteUrl),
    title: full,
    description,
    alternates: {
      canonical: href(lang, path),
      languages: { ...Object.fromEntries(langs.map((l) => [l, href(l, path)])), "x-default": path },
    },
    openGraph: { type: "website", siteName: site.name, title: full, description, url: href(lang, path), locale: t.locale.replace("-", "_"), images: [image] },
    twitter: { card: "summary_large_image", title: full, description, images: [image] },
  };
}
