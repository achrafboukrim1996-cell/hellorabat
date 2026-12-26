import Image from "next/image";
import { plural } from "@/lib/booking";
import { photos } from "@/lib/photos";
import { mapUrl, places, walksFrom } from "@/lib/places";
import ButtonLink from "./ButtonLink";
import { Plus } from "./Icons";
import Photo from "./Photo";
import Walks from "./Walks";

// What booking with HelloRabat includes, one real photo each
export function Values({ title, items }) {
  return (
    <section className="values">
      <h2 className="t-title">{title}</h2>
      <ul>
        {items.map((it) => (
          <li key={it.title}>
            <div className="values-photo"><Photo photo={it.photo} alt="" fill sizes="(min-width: 1200px) 20vw, (min-width: 768px) 32vw, 96px" /></div>
            <h3>{it.title}</h3>
            <p>{it.text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
export function Pair({ items }) {
  return (
    <section className="pair">
      {items.map((photo) => (
        <figure key={photo.id}>
          <Photo photo={photo} alt={photo.caption} fill sizes="(min-width: 768px) 50vw, 100vw" />
        </figure>
      ))}
    </section>
  );
}

// On the home page, simply what there is to see. For one apartment, with the walking times from its door.
export function AreaWalks({ t, from }) {
  const list = from ? walksFrom(from) : places;
  if (list.length < 3) return null;
  const items = list.map(({ id, minutes }) => ({ ...t.walks.items[id], photo: photos[id], alt: t.photos[id], time: minutes && plural(t.walks.minutes, minutes, t.locale) }));
  return <Walks title={t.walks.title} items={items} {...(from && { note: t.walks.note, map: { href: mapUrl(from), label: t.walks.map } })} />;
}

export function Faq({ title, items }) {
  return (
    <section className="faq">
      <h2 className="t-title">{title}</h2>
      <div>
        {items.map((it) => (
          <details key={it.q} name="faq">
            <summary>{it.q}<Plus /></summary>
            <p>{it.a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

export function Closing({ title, button, link, photo, alt }) {
  return (
    <section className="closing">
      <Image src={photo} alt={alt} fill placeholder="blur" sizes="max(100vw, 125vh)" />
      <div>
        <h2 className="t-poster">{title}</h2>
        <ButtonLink href={link} className="btn btn-white">{button}</ButtonLink>
      </div>
    </section>
  );
}
