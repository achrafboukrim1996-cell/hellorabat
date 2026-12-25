import Link from "next/link";
import { href } from "@/lib/routes";
import { site } from "@/lib/site";
import Logo from "./Logo";

export default function Footer({ lang, t, links, languages }) {
  return (
    <footer className="footer">
      <div className="footer-top">
        <Link href={href(lang)} aria-label={t.nav.home} className="footer-logo"><Logo /></Link>
        <ul className="footer-nav">
          {links.map((l) => <li key={l.href}><Link href={l.href}>{l.label}</Link></li>)}
        </ul>
      </div>
      <div className="footer-end">
        <p>
          <span>© {new Date().getFullYear()} {site.name}</span>
          <Link href={href(lang, "/credits")}>{t.footer.credits}</Link>
          <a href="/gestion" rel="nofollow">{t.footer.team}</a>
        </p>
        <ul>
          {languages.map((l) => (
            <li key={l.lang}><a href={href(l.lang)} lang={l.lang} hrefLang={l.lang} aria-current={l.lang === lang ? "true" : undefined}>{l.label}</a></li>
          ))}
        </ul>
      </div>
    </footer>
  );
}
