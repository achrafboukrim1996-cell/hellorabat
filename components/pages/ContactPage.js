import Image from "next/image";
import { departureOf, fromQuery, labelled } from "@/lib/booking";
import { formatRange } from "@/lib/dates";
import { getDict } from "@/lib/i18n";
import { photos } from "@/lib/photos";
import { publicApartment } from "@/lib/server/apartments";
import { getSettings, whatsappUrl } from "@/lib/server/settings";
import ContactForm from "../ContactForm";
import PrivacyNote from "../PrivacyNote";

export default async function ContactPage({ lang, search }) {
  const t = getDict(lang);
  const [{ whatsapp, email, phone }, apartment] = await Promise.all([getSettings(), publicApartment(search.appartement)]);
  // Somebody asking for a price does not write the apartment and the dates again
  const stay = apartment && fromQuery(search, apartment.capacity);
  const to = stay && departureOf(stay);
  const about = [apartment?.name, to && formatRange(stay.from, to, t.locale, { day: "numeric", month: "long", year: "numeric" }), to && labelled(t.booking.guests, stay.guests, t.locale)].filter(Boolean).join("\n");

  return (
    <>
      <section className="contact">
        <div>
          <h1 className="t-poster">{t.contact.title}</h1>
          <p>{t.contact.lead}</p>
          {(whatsapp || phone || email) && (
            <ul className="contact-ways">
              {whatsapp && <li><a className="link" href={whatsappUrl(whatsapp, about)} target="_blank" rel="noopener noreferrer">{t.contact.whatsapp}</a></li>}
              {phone && <li><a className="link" href={`tel:${phone.replace(/[^\d+]/g, "")}`} dir="ltr">{phone}</a></li>}
              {email && <li><a className="link" href={`mailto:${email}`} dir="ltr">{email}</a></li>}
            </ul>
          )}
        </div>
        <ContactForm lang={lang} t={t.contact} sending={t.checkout.sending} about={about && `${about}\n`}><PrivacyNote lang={lang} /></ContactForm>
      </section>
      <div className="wide-photo">
        <Image src={photos.oudayas} alt={t.photos.oudayas} fill placeholder="blur" sizes="max(100vw, 110vh)" />
      </div>
    </>
  );
}
