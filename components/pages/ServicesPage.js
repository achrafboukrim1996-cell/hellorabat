import { getDict } from "@/lib/i18n";
import { photos } from "@/lib/photos";
import { href } from "@/lib/routes";
import Photo from "../Photo";
import { Closing } from "../Sections";

export default function ServicesPage({ lang }) {
  const t = getDict(lang);

  return (
    <>
      <section className="services">
        <h1 className="t-poster">{t.services.title}</h1>
        <ul className="rooms">
          {t.services.items.map((it) => (
            <li key={it.title}>
              <div className="rooms-photo"><Photo photo={photos[it.photo]} alt="" fill sizes="(min-width: 640px) 55vw, 100vw" /></div>
              <div><h2 className="t-title">{it.title}</h2><p>{it.text}</p></div>
            </li>
          ))}
        </ul>
      </section>
      <Closing title={t.closing.title} button={t.closing.button} link={href(lang, "/appartements")} photo={photos.oudayas} alt="" />
    </>
  );
}
