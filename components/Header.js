"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { CURRENCY_COOKIE, symbols } from "@/lib/currency";
import { href, stripLang } from "@/lib/routes";
import { Check, Close, Menu, WhatsApp } from "./Icons";
import Logo from "./Logo";

// Pages that open on a large photo with the booking form. On small screens the round WhatsApp button would cover it:
// the header carries WhatsApp until the visitor scrolls.
const onPhoto = (path) => path === "/" || /^\/appartements\/./.test(path);

export default function Header({ lang, t, links, account, strip, languages, whatsapp, currency }) {
  const router = useRouter();
  const path = stripLang(usePathname());
  const { short } = languages.find((l) => l.lang === lang);
  const [scrolled, setScrolled] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const langBox = useRef(null);
  const menu = useRef(null);

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 24);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);

  useEffect(() => {
    if (!langOpen) return;
    const onPointer = (e) => !langBox.current.contains(e.target) && setLangOpen(false);
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      setLangOpen(false);
      langBox.current.querySelector("button").focus();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [langOpen]);

  const closeMenu = () => menu.current.close();
  // Kept for a year, and stronger than the country
  const choose = (code) => {
    document.cookie = `${CURRENCY_COOKIE}=${code}; path=/; max-age=31536000; samesite=lax`;
    setLangOpen(false);
    // The highest price typed in the search was in the other currency
    const search = new URLSearchParams(location.search);
    if (search.has("prix")) {
      search.delete("prix");
      router.replace(`${location.pathname}?${search}`);
    }
    router.refresh();
  };

  return (
    <header className={`header ${scrolled ? "is-scrolled" : onPhoto(path) ? "at-top" : ""} ${!scrolled && path === "/" ? "clear" : ""}`}>
      <div className="header-in">
        <Link href={href(lang)} aria-label={t.home} className="header-logo"><Logo /></Link>
        <nav className="nav" aria-label={t.main}>
          {links.map((l) => <Link key={l.href} href={l.href} aria-current={l.href === href(lang, path) ? "page" : undefined}><span>{l.label}</span></Link>)}
        </nav>
        <div className="header-tools">
          <Link href={account.href} prefetch={false} className="header-account" aria-current={account.href === href(lang, path) ? "page" : undefined}><span>{account.label}</span></Link>
          {whatsapp && <a className="icon-btn header-whatsapp" href={whatsapp} target="_blank" rel="noopener noreferrer" aria-label={t.whatsapp}><WhatsApp /></a>}
          <div className="langs" ref={langBox}>
            <button type="button" className="langs-btn" aria-expanded={langOpen} aria-controls="langues" aria-label={`${short}${currency ? `, ${t.currencies[currency]}` : ""}, ${currency ? t.languageAndCurrency : t.language}`} onClick={() => setLangOpen(!langOpen)}>
              <span>{short}{currency && <> <i aria-hidden="true">·</i> {symbols[currency]}</>}</span>
            </button>
            {langOpen && (
              <div className="langs-list" id="langues">
                {currency && <p id="langues-titre">{t.languageTitle}</p>}
                <ul aria-labelledby={currency ? "langues-titre" : undefined}>
                  {languages.map((l) => (
                    <li key={l.lang}>
                      {/* a full page load, since the language changes the whole document */}
                      <a href={href(l.lang, path)} lang={l.lang} hrefLang={l.lang} aria-current={l.lang === lang ? "true" : undefined}>
                        {l.label}{l.lang === lang && <Check />}
                      </a>
                    </li>
                  ))}
                </ul>
                {currency && (
                  <>
                    <p id="devises-titre">{t.currencyTitle}</p>
                    <ul aria-labelledby="devises-titre">
                      {Object.keys(symbols).map((code) => (
                        <li key={code}><button type="button" aria-pressed={code === currency} onClick={() => choose(code)}><span>{t.currencies[code]} <small>{symbols[code]}</small></span>{code === currency && <Check />}</button></li>
                      ))}
                    </ul>
                  </>
                )}
              </div>
            )}
          </div>
          <Link href={links[0].href} className="header-book">{t.book}</Link>
          <button type="button" className="icon-btn burger" aria-label={t.menu} onClick={() => menu.current.showModal()}><Menu /></button>
        </div>
      </div>

      <dialog ref={menu} className="menu" aria-label={t.main}>
        <div className="menu-top">
          <button type="button" className="icon-btn" aria-label={t.close} onClick={closeMenu}><Close /></button>
        </div>
        <div className="menu-head">
          <p className="t-heading">{links[0].label}</p>
          <Link href={links[0].href} className="link" onClick={closeMenu}>{t.book}</Link>
        </div>
        <ul className="menu-strip">
          {strip.map((a) => (
            <li key={a.href}>
              <Link href={a.href} onClick={closeMenu}>
                <span className="menu-photo"><Image src={a.photo} alt="" fill sizes="140px" /></span>
                {a.title}
              </Link>
            </li>
          ))}
        </ul>
        <ul className="menu-links">
          {[...links, account].map((l) => <li key={l.href}><Link href={l.href} prefetch={l === account ? false : undefined} className="t-heading" onClick={closeMenu}>{l.label}</Link></li>)}
        </ul>
      </dialog>
    </header>
  );
}
