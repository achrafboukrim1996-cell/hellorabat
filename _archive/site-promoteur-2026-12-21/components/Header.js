"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { SITE, projects, TYPES } from "@/lib/data";
import { Phone, Menu, Close, User } from "./Icons";
import Logo from "./Logo";

export default function Header() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  // pages that start with a full-bleed photo get a transparent header
  const hasPhotoHero = path === "/" || /^\/projets\/[^/]+$/.test(path);

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 60);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  useEffect(() => setOpen(false), [path]);
  useEffect(() => { document.body.style.overflow = open ? "hidden" : ""; }, [open]);

  const over = hasPhotoHero && !scrolled;
  return (
    <>
      <header className={`header ${over ? "over" : "solid"}`}>
        <div className="container">
          <Link href="/" className="logo" aria-label="HelloRabat — accueil">
            <Logo light={over} />
          </Link>
          <div className="header-right">
            <a className="phone" href={SITE.phoneHref}><Phone /><span>{SITE.phone}</span></a>
            <button className="menu-btn" onClick={() => setOpen(true)} aria-label="Ouvrir le menu"><Menu /></button>
          </div>
        </div>
      </header>

      <div className={`menu-overlay ${open ? "open" : ""}`} aria-hidden={!open}>
        <div className="container top">
          <Link href="/" aria-label="HelloRabat — accueil"><Logo light /></Link>
          <button className="menu-close" onClick={() => setOpen(false)} aria-label="Fermer le menu"><Close /></button>
        </div>
        <div className="container menu-links">
          <div className="big">
            <Link href="/">Accueil</Link>
            <Link href="/projets">Nos projets</Link>
            <Link href="/a-propos">À propos</Link>
            <Link href="/contact">Contact</Link>
          </div>
          <div className="small">
            {TYPES.map((t) => (
              <div key={t} style={{ marginBottom: 22 }}>
                <h6>{t === "Lots" ? "Lots de terrains" : t + "s"}</h6>
                {projects.filter((p) => p.type === t).map((p) => (
                  <Link key={p.slug} className="label" href={`/projets/${p.slug}`}>{p.name}</Link>
                ))}
              </div>
            ))}
            <a href={SITE.phoneHref} style={{ display: "flex", gap: 8, alignItems: "center" }}><Phone /> {SITE.phone}</a>
            <Link href="/contact" style={{ display: "flex", gap: 8, alignItems: "center" }}><User /> Accès client</Link>
          </div>
        </div>
      </div>
    </>
  );
}
