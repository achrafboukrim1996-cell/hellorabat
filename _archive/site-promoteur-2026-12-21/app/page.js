import Link from "next/link";
import HeroSlider from "@/components/HeroSlider";
import ProjectsSection from "@/components/ProjectsSection";
import Carousel from "@/components/Carousel";
import Faq from "@/components/Faq";
import { projects, heroSlugs, testimonials, faqs, SITE } from "@/lib/data";
import { User, Calendar, Headset, Phone, Pencil } from "@/components/Icons";

const tagline = "Les perspectives s'ouvrent là où la confiance grandit.";

export default function Home() {
  const hero = heroSlugs.map((s) => projects.find((p) => p.slug === s));
  return (
    <>
      <HeroSlider items={hero} />

      {/* Tagline marquee + about teaser */}
      <section className="about-intro">
        <div className="marquee" style={{ position: "absolute", left: 0, right: 0, top: 130 }}>
          <div className="marquee-track">
            {[0, 1, 2, 3].map((k) => <span key={k}>{tagline}</span>)}
          </div>
        </div>
        <div className="about-shape">
          <div className="bg slant" />
          <img src="/images/villa-piscine.jpg" alt="" />
        </div>
        <Link href="/a-propos" className="about-link">À propos de HelloRabat</Link>
      </section>

      {/* Wide banner (the reference uses a brand video here) */}
      <div className="container">
        <div className="banner">
          <img src="/images/villa-nuit.jpg" alt="" />
          <div className="cap">
            <p className="label" style={{ color: "var(--sun)", marginBottom: 8 }}>HelloRabat</p>
            <h3>Construire la capitale de demain, avec le savoir-faire d'aujourd'hui.</h3>
          </div>
        </div>
      </div>

      <ProjectsSection items={projects} />

      {/* Service block */}
      <section className="section">
        <div className="container service">
          <div className="service-main">
            <div className="txt">
              <h2>HelloRabat m&apos;accompagne dans mon projet</h2>
              <ul>
                <li><User /> Un interlocuteur unique pour m&apos;accompagner tout au long de mon parcours.</li>
                <li><Calendar /> Un parcours client clair et sans surprise.</li>
              </ul>
            </div>
            <div className="service-figure">
              <div className="door" />
              <img src="/images/conseillere.jpg" alt="Conseillère HelloRabat" />
            </div>
          </div>
          <div className="service-side">
            <div className="svc-box">
              <Headset />
              <h3>Service client</h3>
              <p>Vous avez une question sur votre achat immobilier avec nous ?</p>
              <div className="btn-row">
                <Link href="/contact" className="btn-line label">Accédez au formulaire</Link>
                <Link href="/contact" className="btn-line" aria-label="Formulaire"><Pencil /></Link>
              </div>
            </div>
            <div className="svc-box">
              <Phone s={26} />
              <h3>Par téléphone</h3>
              <p>{SITE.hours}</p>
              <div className="btn-row">
                <a href={SITE.phoneHref} className="btn-line label">{SITE.phone}</a>
                <a href={SITE.phoneHref} className="btn-line" aria-label="Appeler"><Phone s={14} /></a>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section className="section">
        <div className="sec-head">
          <div className="container"><h2 className="sec-title">Votre confiance est notre plus belle récompense.</h2></div>
        </div>
        <Carousel>
          {testimonials.map((t) => (
            <div className="tcard" key={t.name}>
              <span className="q">"</span>
              <h4>{t.name}</h4>
              <p>{t.text}</p>
              <small>{t.date}</small>
            </div>
          ))}
        </Carousel>
      </section>

      {/* FAQ */}
      <section className="section">
        <div className="sec-head">
          <div className="container"><h2 className="sec-title">Foire Aux Questions</h2></div>
        </div>
        <Faq items={faqs} />
      </section>
    </>
  );
}
