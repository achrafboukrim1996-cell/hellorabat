import Image from "next/image";
import Link from "next/link";
import { mapUrl } from "@/lib/site";
import { plural } from "@/lib/booking";
import { photos, walks } from "@/lib/photos";
import { Plus } from "./Icons";
import Walks from "./Walks";

export function Panels({ title, items, alts, link }) {
  return (
    <section className="panels">
      <h2 className="t-title">{title}</h2>
      <ul>
        {items.map((it) => (
          <li key={it.id}>
            <Link href={`${link}#${it.id}`}>
              <Image src={photos[it.photo]} alt={alts[it.photo]} fill placeholder="blur" sizes="(min-width: 1024px) max(50vw, 56vh), max(82vw, 55vh)" />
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
      {items.map((it) => (
        <figure key={it.alt}>
          <Image src={it.photo} alt={it.alt} fill placeholder="blur" sizes="(min-width: 768px) 50vw, 100vw" style={{ objectPosition: it.position }} />
          {it.title && <figcaption className="t-heading">{it.title}</figcaption>}
        </figure>
      ))}
    </section>
  );
}

export function AreaWalks({ t }) {
  const items = walks.map(({ id, minutes }) => ({ ...t.walks.items[id], photo: photos[id], alt: t.photos[id], time: plural(t.walks.minutes, minutes, t.locale) }));
  return <Walks title={t.walks.title} items={items} note={t.walks.note} map={{ href: mapUrl, label: t.walks.map }} />;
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
