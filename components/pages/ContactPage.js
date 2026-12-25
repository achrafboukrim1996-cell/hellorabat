import Image from "next/image";
import { getDict } from "@/lib/i18n";
import { photos } from "@/lib/photos";
import { publicApartment } from "@/lib/server/apartments";
import { getSettings, whatsappUrl } from "@/lib/server/settings";
import ContactForm from "../ContactForm";

export default async function ContactPage({ lang, search }) {
  const t = getDict(lang);
  const [{ whatsapp, email, phone }, apartment] = await Promise.all([getSettings(), publicApartment(search.appartement)]);

  return (
    <>
      <section className="contact">
        <div>
          <h1 className="t-poster">{t.contact.title}</h1>
          <p>{t.contact.lead}</p>
          {(whatsapp || phone || email) && (
            <ul className="contact-ways">
              {whatsapp && <li><a className="link" href={whatsappUrl(whatsapp)} target="_blank" rel="noopener noreferrer">{t.contact.whatsapp}</a></li>}
              {phone && <li><a className="link" href={`tel:${phone.replace(/[^\d+]/g, "")}`} dir="ltr">{phone}</a></li>}
              {email && <li><a className="link" href={`mailto:${email}`} dir="ltr">{email}</a></li>}
            </ul>
          )}
        </div>
        <ContactForm lang={lang} t={t.contact} sending={t.checkout.sending} about={apartment ? `${apartment.name}\n` : ""} />
      </section>
      <div className="wide-photo">
        <Image src={photos.oudayas} alt={t.photos.oudayas} fill placeholder="blur" sizes="max(100vw, 110vh)" />
      </div>
    </>
  );
}
