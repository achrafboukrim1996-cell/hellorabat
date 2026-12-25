import { arabic, sans } from "@/lib/fonts";
import { getDict, languageList } from "@/lib/i18n";
import { href } from "@/lib/routes";
import { publicApartments } from "@/lib/server/apartments";
import { getSettings, whatsappUrl } from "@/lib/server/settings";
import Footer from "./Footer";
import Header from "./Header";
import { WhatsApp } from "./Icons";

// The page shell shared by the French routes and the translated ones.
export default async function Document({ lang, children }) {
  const t = getDict(lang);
  const [apartments, { whatsapp }] = await Promise.all([publicApartments(), getSettings()]);
  const links = [
    { href: href(lang, "/appartements"), label: t.nav.apartments },
    { href: href(lang, "/services"), label: t.nav.services },
    { href: href(lang, "/galerie"), label: t.nav.gallery },
    { href: href(lang, "/contact"), label: t.nav.contact },
  ];
  const strip = apartments.slice(0, 8).map((a) => ({ title: a.name, photo: a.photos[0].src, href: href(lang, `/appartements/${a.slug}`) }));

  return (
    <html lang={lang} dir={t.dir} className={`${sans.variable} ${arabic.variable}`} data-scroll-behavior="smooth" suppressHydrationWarning>
      <body>
        <a className="skip" href="#contenu">{t.nav.skip}</a>
        <Header lang={lang} t={t.nav} links={links} strip={strip} languages={languageList} />
        <main id="contenu">{children}</main>
        <Footer lang={lang} t={t} links={links} languages={languageList} />
        {whatsapp && <aside aria-label="WhatsApp"><a className="whatsapp" href={whatsappUrl(whatsapp)} target="_blank" rel="noopener noreferrer" aria-label={t.nav.whatsapp}><WhatsApp /></a></aside>}
      </body>
    </html>
  );
}
