import Link from "next/link";
import { placeOf } from "@/lib/facts";
import { getDict } from "@/lib/i18n";
import { href } from "@/lib/routes";
import { inLang, publicApartments } from "@/lib/server/apartments";
import Photo from "../Photo";

const SHOWN = 6; // photos per apartment, the rest is on its own page

export default async function GalleryPage({ lang }) {
  const t = getDict(lang);
  const apartments = await publicApartments();

  return (
    <div className="wall">
      <h1 className="t-poster">{t.gallery.title}</h1>
      {apartments.map((a) => (
        <section key={a.id}>
          <div className="wall-head">
            <h2 className="t-title"><Link href={href(lang, `/appartements/${a.slug}`)} lang="fr">{a.name}</Link></h2>
            <p>{placeOf(a)}</p>
          </div>
          <ul>
            {a.photos.slice(0, SHOWN).map((p) => (
              <li key={p.id} style={{ "--ratio": p.width / p.height }}>
                <Photo photo={p} alt={inLang(p.caption, lang)} sizes="(min-width: 640px) 60vw, 100vw" />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
