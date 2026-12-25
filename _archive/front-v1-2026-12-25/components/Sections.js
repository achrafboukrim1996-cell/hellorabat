import Image from "next/image";
import Link from "next/link";
import { plural } from "@/lib/booking";
import { photos } from "@/lib/photos";
import { mapUrl, places, walksFrom } from "@/lib/places";
import { Plus } from "./Icons";
import Photo from "./Photo";
import Walks from "./Walks";

export function Panels({ title, items, more }) {
  return (
    <section className="panels">
      <div className="panels-head">
        <h2 className="t-title">{title}</h2>
        {more && <Link href={more.href} className="link">{more.label}</Link>}
      </div>
      <ul>
        {items.map((it) => (
          <li key={it.href}>
            <Link href={it.href}>
              <Photo photo={it.photo} alt="" fill sizes={items.length > 1 ? "(min-width: 1024px) max(50vw, 56vh), max(82vw, 55vh)" : "max(100vw, 110vh)"} />
              <span className="panel-text">
                <strong>{it.title}</strong>
                {it.lines.map((line) => <span key={line}>{line}</span>)}
              </span>
            </Link>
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
        <Link href={link} className="btn btn-white">{button}</Link>
      </div>
    </section>
  );
}
