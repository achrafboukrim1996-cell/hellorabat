import ApartmentPage from "@/components/pages/ApartmentPage";
import { facts, placeOf } from "@/lib/facts";
import { getDict } from "@/lib/i18n";
import { pageMeta } from "@/lib/meta";
import { langOf } from "@/lib/routes";
import { inLang, publicApartment } from "@/lib/server/apartments";

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const lang = await langOf(params);
  const a = await publicApartment(slug);
  if (!a) return {};
  const t = getDict(lang);
  return pageMeta(lang, "apartments", {
    title: `${a.name}, ${placeOf(a)}`,
    description: (inLang(a.description, lang) || facts(t, a).join(". ")).slice(0, 200),
    path: `/appartements/${slug}`,
    image: { url: a.photos[0].src.replace(".webp", ".jpg"), width: 1200, height: 630, alt: inLang(a.photos[0].caption, lang) || a.name },
  });
}

export default async function Page({ params }) {
  return <ApartmentPage lang={await langOf(params)} slug={(await params).slug} />;
}
