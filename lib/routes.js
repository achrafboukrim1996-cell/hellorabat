export const defaultLang = "fr";
export const otherLangs = ["en", "es", "ar"];
export const langs = [defaultLang, ...otherLangs];

// French lives at the root, the other languages under their own prefix.
export function href(lang, path = "/") {
  if (lang === defaultLang) return path;
  return `/${lang}${path.replace(/^\/(?=#|$)/, "")}`;
}

// The [lang] pages reuse the French ones, which have no lang in their address
export const langOf = async (params) => (await params).lang ?? defaultLang;

export const stripLang = (path) => path.replace(/^\/(en|es|ar)(?=\/|$)/, "") || "/";
