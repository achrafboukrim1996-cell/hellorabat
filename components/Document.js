import { arabic, sans } from "@/lib/fonts";
import { getDict, languageList } from "@/lib/i18n";
import { href } from "@/lib/routes";
import { currentAffiliate, currentClient, currentUser } from "@/lib/server/auth";
import { visitorCurrency } from "@/lib/server/currency";
import { getSettings, whatsappUrl } from "@/lib/server/settings";
import { publicApartments } from "@/lib/server/apartments";
import Footer from "./Footer";
import Header from "./Header";
import { WhatsApp } from "./Icons";

// The page shell shared by the French routes and the translated ones.
export default async function Document({ lang, children }) {
  const t = getDict(lang);
  const [apartments, settings, user, affiliate, client, currency] = await Promise.all([publicApartments(), getSettings(), currentUser(), currentAffiliate(), currentClient(), visitorCurrency()]);
  const whatsapp = settings.whatsapp && whatsappUrl(settings.whatsapp);
  const links = [
    { href: href(lang, "/appartements"), label: t.nav.apartments },
    { href: href(lang, "/services"), label: t.nav.services },
    { href: href(lang, "/galerie"), label: t.nav.gallery },
    { href: href(lang, "/contact"), label: t.nav.contact },
    ...(user || affiliate ? [] : [{ href: href(lang, "/devenir-affilie"), label: t.nav.join }]),
  ];
  const account = user ? { href: "/gestion", label: t.footer.team }
    : affiliate ? { href: href(lang, "/affilie"), label: t.nav.affiliate }
    : client ? { href: href(lang, "/mon-compte"), label: t.nav.account }
    : { href: href(lang, "/connexion"), label: t.nav.login };
  const strip = apartments.slice(0, 8).map((a) => ({ title: a.name, photo: a.photos[0].src, href: href(lang, `/appartements/${a.slug}`) }));

  return (
    <html lang={lang} dir={t.dir} className={`${sans} ${arabic}`} data-scroll-behavior="smooth">
      <body>
        <a className="skip" href="#contenu">{t.nav.skip}</a>
        <Header lang={lang} t={t.nav} links={links} account={account} strip={strip} languages={languageList} whatsapp={whatsapp} currency={currency?.code} />
        <main id="contenu">{children}</main>
        <Footer lang={lang} t={t} links={links} languages={languageList} contact={settings} />
        {whatsapp && <aside aria-label="WhatsApp"><a className="whatsapp" href={whatsapp} target="_blank" rel="noopener noreferrer" aria-label={t.nav.whatsapp}><WhatsApp /></a></aside>}
      </body>
    </html>
  );
}
