import ContactForm from "@/components/ContactForm";
import { SITE } from "@/lib/data";
import { Phone, Headset } from "@/components/Icons";

export const metadata = { title: "Contact - HelloRabat" };

export default function Contact() {
  return (
    <div className="page-top">
      <div className="container intro-head">
        <h1>Contact</h1>
        <p>Vous avez une question sur votre achat immobilier avec nous ? Notre équipe vous répond.</p>
      </div>
      <div className="container two-col" style={{ paddingTop: 20 }}>
        <div className="service-side">
          <div className="svc-box">
            <Phone s={26} />
            <h3>Par téléphone</h3>
            <p>{SITE.hours}</p>
            <a href={SITE.phoneHref} className="btn-line label">{SITE.phone}</a>
          </div>
          <div className="svc-box">
            <Headset />
            <h3>Showroom</h3>
            <p>{SITE.address[0]}, {SITE.address[1]}<br /><a href={`mailto:${SITE.email}`} style={{ color: "var(--brand)" }}>{SITE.email}</a></p>
          </div>
        </div>
        <ContactForm title="Formulaire de contact" />
      </div>
    </div>
  );
}
