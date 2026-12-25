import { arabic, sans } from "@/lib/fonts";
import { getDict, languageList } from "@/lib/i18n";
import { photos } from "@/lib/photos";
import { href } from "@/lib/routes";
import Footer from "./Footer";
import Header from "./Header";
import MobileBar from "./MobileBar";

export const navLinks = (lang, nav) => [
  { href: href(lang, "/appartement"), label: nav.apartment },
  { href: href(lang, "/#quartier"), label: nav.area },
  { href: href(lang, "/contact"), label: nav.contact },
];

// The page shell shared by the French routes and the translated ones.
export default function Document({ lang, children }) {
  const t = getDict(lang);
  const links = navLinks(lang, t.nav);
  const book = { href: href(lang, "/appartement#reserver"), label: t.nav.book };
  const rooms = t.rooms.items.map((r) => ({ title: r.title, photo: photos[r.photo], href: href(lang, `/appartement#${r.id}`) }));

  return (
    <html lang={lang} dir={t.dir} className={`${sans.variable} ${arabic.variable}`} data-scroll-behavior="smooth" suppressHydrationWarning>
      <body>
        <a className="skip" href="#contenu">{t.nav.skip}</a>
        <Header lang={lang} t={t.nav} links={links} book={book} rooms={rooms} languages={languageList} />
        <main id="contenu">{children}</main>
        <Footer lang={lang} t={t} links={links} languages={languageList} />
        <MobileBar title={t.apartment.title} text={t.apartment.facts[0]} book={book} />
      </body>
    </html>
  );
}
