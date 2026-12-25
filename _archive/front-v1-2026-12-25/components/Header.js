"use client";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { href, stripLang } from "@/lib/routes";
import { Check, Close, Menu } from "./Icons";
import Logo from "./Logo";

// Pages that start with a full-bleed photo get a transparent header, with white text on the dark one
const overPhoto = (path) => (path === "/" ? "clear" : /^\/appartements\/./.test(path) ? "clear on-photo" : "");

export default function Header({ lang, t, links, strip, languages }) {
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

  return (
    <header className={`header ${scrolled ? "" : overPhoto(path)}`}>
      <div className="header-in">
        <Link href={href(lang)} aria-label={t.home}><Logo /></Link>
        <nav className="nav" aria-label={t.main}>
          {links.map((l) => <Link key={l.href} href={l.href} aria-current={l.href === href(lang, path) ? "page" : undefined}><span>{l.label}</span></Link>)}
          <Link href={links[0].href} className="nav-book"><span>{t.book}</span></Link>
        </nav>
        <div className="langs" ref={langBox}>
          <button type="button" className="langs-btn" aria-expanded={langOpen} aria-controls="langues" aria-label={`${short}, ${t.language}`} onClick={() => setLangOpen(!langOpen)}>
            <span>{short}</span>
          </button>
          {langOpen && (
            <ul className="langs-list" id="langues">
              {languages.map((l) => (
                <li key={l.lang}>
                  {/* a full page load, since the language changes the whole document */}
                  <a href={href(l.lang, path)} lang={l.lang} hrefLang={l.lang} aria-current={l.lang === lang ? "true" : undefined}>
                    {l.label}{l.lang === lang && <Check />}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
        <button type="button" className="icon-btn burger" aria-label={t.menu} onClick={() => menu.current.showModal()}><Menu /></button>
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
          {links.map((l) => <li key={l.href}><Link href={l.href} className="t-heading" onClick={closeMenu}>{l.label}</Link></li>)}
        </ul>
      </dialog>
    </header>
  );
}
