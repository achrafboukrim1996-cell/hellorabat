import Link from "./PageLink";
import { href } from "@/lib/routes";
import { whatsappUrl } from "@/lib/server/settings";
import { maker, site } from "@/lib/site";
import Logo from "./Logo";

export default function Footer({ lang, t, links, languages, contact: { phone, email, whatsapp } }) {
  return (
    <footer className="footer">
      <div className="footer-top">
        <div className="footer-brand">
          <Link href={href(lang)} aria-label={t.nav.home} className="footer-logo"><Logo detailed /></Link>
          <p>{t.hero.kicker}</p>
        </div>
        <ul className="footer-nav">
          {links.map((l) => <li key={l.href}><Link href={l.href}>{l.label}</Link></li>)}
        </ul>
        <ul className="footer-contact">
          <li><Link href={href(lang, "/contact")}>{t.contact.title}</Link></li>
          {whatsapp && <li><a href={whatsappUrl(whatsapp)} target="_blank" rel="noopener noreferrer">{t.contact.whatsapp}</a></li>}
          {phone && <li><a href={`tel:${phone.replace(/[^\d+]/g, "")}`} dir="ltr">{phone}</a></li>}
          {email && <li><a href={`mailto:${email}`} dir="ltr">{email}</a></li>}
        </ul>
      </div>
      <div className="footer-end">
        <p>
          <span>© {new Date().getFullYear()} {site.name}</span>
          <Link href={href(lang, "/confidentialite")}>{t.privacy.title}</Link>
          <Link href={href(lang, "/credits")}>{t.footer.credits}</Link>
          <Link href={href(lang, "/devenir-affilie")}>{t.footer.affiliate}</Link>
          <a href="/gestion" rel="nofollow">{t.footer.team}</a>
        </p>
        <ul>
          {languages.map((l) => (
            <li key={l.lang}><a href={href(l.lang)} lang={l.lang} hrefLang={l.lang} aria-current={l.lang === lang ? "true" : undefined}>{l.label}</a></li>
          ))}
        </ul>
      </div>
      <p className="footer-by">{t.footer.madeBy} <a href={maker.url} target="_blank" rel="noopener" lang="en">{maker.name}</a></p>
    </footer>
  );
}
