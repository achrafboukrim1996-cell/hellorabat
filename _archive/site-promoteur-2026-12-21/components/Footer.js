import Link from "next/link";
import { SITE, projects, soldOut } from "@/lib/data";
import { Phone, User, LinkedIn, Instagram, Facebook } from "./Icons";
import Logo from "./Logo";

const cols = [
  ["Villas", "Villa"],
  ["Appartements", "Appartement"],
  ["Lots de terrains", "Lots"],
];

export default function Footer() {
  return (
    <footer className="footer">
      <div className="container">
        <div className="f-grid">
          <div>
            <Link href="/" className="f-logo" aria-label="HelloRabat — accueil"><Logo light /></Link>
            <p className="label f-lbl">Adresse</p>
            <p className="f-small">{SITE.address[0]}<br />{SITE.address[1]}</p>
            <p className="label f-lbl">Email</p>
            <a className="f-small" href={`mailto:${SITE.email}`}>{SITE.email}</a>
            <a className="f-phone" href={SITE.phoneHref}><Phone s={18} /> {SITE.phone}</a>
            <div className="socials">
              <a href={SITE.social.linkedin} aria-label="LinkedIn"><LinkedIn /></a>
              <a href={SITE.social.instagram} aria-label="Instagram"><Instagram /></a>
              <a href={SITE.social.facebook} aria-label="Facebook"><Facebook /></a>
            </div>
          </div>
          {cols.map(([title, type]) => (
            <div className="f-col" key={type}>
              <h5>{title}</h5>
              {projects.filter((p) => p.type === type).map((p) => (
                <Link key={p.slug} className="label" href={`/projets/${p.slug}`}>{p.name}</Link>
              ))}
              {soldOut[type].map((n) => (
                <div key={n}>
                  <span className="so label" style={{ fontWeight: 500 }}>{n}</span>
                  <span className="sold label">Sold out</span>
                </div>
              ))}
            </div>
          ))}
          <div className="f-nav">
            <Link href="/a-propos">À propos</Link>
            <Link href="/projets">Nos projets</Link>
            <Link href="/contact">Contact</Link>
            <Link href="/contact" style={{ display: "flex", gap: 8, alignItems: "center", marginTop: 22 }}><User /> Accès client</Link>
          </div>
        </div>
        <p className="f-copy">2026 @ HelloRabat. Tous droits réservés</p>
      </div>
    </footer>
  );
}
