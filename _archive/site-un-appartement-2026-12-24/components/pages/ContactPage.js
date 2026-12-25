import Image from "next/image";
import { channel } from "@/lib/booking";
import { getDict } from "@/lib/i18n";
import { photos } from "@/lib/photos";
import ContactForm from "../ContactForm";

export default function ContactPage({ lang }) {
  const t = getDict(lang);
  const { lead, send, ...form } = t.contact;

  return (
    <>
      <section className="contact">
        <div>
          <h1 className="t-poster">{t.contact.title}</h1>
          <p>{lead[channel]}</p>
        </div>
        <ContactForm lang={lang} t={{ ...form, send: send[channel] }} />
      </section>
      <div className="wide-photo">
        <Image src={photos.oudayas} alt={t.photos.oudayas} fill placeholder="blur" sizes="max(100vw, 110vh)" />
      </div>
    </>
  );
}
