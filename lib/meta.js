import { getDict } from "./i18n";
import { href, langs } from "./routes";
import { site, siteUrl } from "./site";

export const paths = { home: "/", apartments: "/appartements", services: "/services", gallery: "/galerie", contact: "/contact", credits: "/credits", privacy: "/confidentialite", affiliate: "/devenir-affilie", affiliateTerms: "/conditions-affilies" };

export const viewport = { width: "device-width", initialScale: 1, themeColor: "#ffffff" };

// `own` replaces the texts, address and image of the dictionary, for a page about one apartment
export function pageMeta(lang, page, own = {}) {
  const t = getDict(lang);
  const { title, description } = { ...t.meta[page], ...own };
  const path = own.path ?? paths[page];
  const full = title.includes(site.name) ? title : `${title} | ${site.name}`;
  const image = own.image ?? { url: `/images/partage/${lang}.jpg`, width: 1200, height: 630, alt: t.hero.alt };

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

// Booking pages belong to one visitor: they stay out of search engines
export function privateMeta(lang, page) {
  const { title, description } = getDict(lang).meta[page];
  return { title: `${title} | ${site.name}`, description, robots: { index: false, follow: false } };
}
