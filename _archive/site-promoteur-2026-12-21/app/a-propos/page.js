import Link from "next/link";

export const metadata = { title: "À propos - HelloRabat" };

const values = [
  ["Al Kalma", "La parole donnée : nous tenons nos engagements, de la signature à la remise des clés."],
  ["Maîtrise", "Nous maîtrisons toute la chaîne de valeur, du foncier à la livraison."],
  ["Délais", "Des calendriers réalistes et respectés, communiqués en toute transparence."],
  ["Qualité", "Des matériaux sélectionnés et des finitions soignées, contrôlées à chaque étape."],
];

export default function APropos() {
  return (
    <div className="page-top">
      <div className="container intro-head">
        <h1>À propos de HelloRabat</h1>
        <p>Promoteur immobilier ancré à Rabat, nous imaginons des lieux de vie qui s&apos;inscrivent dans l&apos;identité de la capitale, entre patrimoine et modernité.</p>
      </div>
      <div className="container">
        <div className="banner"><img src="/images/villa-moderne.jpg" alt="" /></div>
      </div>
      <section className="section">
        <div className="sec-head"><div className="container"><h2 className="sec-title">Nos engagements</h2></div></div>
        <div className="container grid-projects" style={{ paddingTop: 30 }}>
          {values.map(([t, d]) => (
            <div className="tcard" key={t} style={{ minHeight: 0 }}>
              <h4 style={{ color: "var(--brand)" }}>{t}</h4>
              <p style={{ fontStyle: "normal", marginBottom: 0 }}>{d}</p>
            </div>
          ))}
        </div>
        <div className="container" style={{ paddingTop: 40 }}>
          <Link href="/projets" className="link-under label">Découvrir nos projets</Link>
        </div>
      </section>
    </div>
  );
}
