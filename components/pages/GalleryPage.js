import { placeOf } from "@/lib/facts";
import { getDict } from "@/lib/i18n";
import { href } from "@/lib/routes";
import { inLang, publicApartments } from "@/lib/server/apartments";
import Photo from "../Photo";
import Link from "../PageLink";

const SHOWN = 6; // photos per apartment, the rest is on its own page
const ROW = 3.3; // a good row is about this many times wider than high

// Cuts the photos into full rows of similar heights. Each photo gets its share of the width of its row.
function inRows(photos) {
  if (!photos.length) return { cost: 0, items: [] };
  return photos
    .map((_, i) => {
      const row = photos.slice(0, i + 1);
      const width = row.reduce((sum, p) => sum + p.width / p.height, 0);
      const rest = inRows(photos.slice(i + 1));
      return { cost: Math.log(width / ROW) ** 2 + rest.cost, items: [...row.map((p) => ({ ...p, share: p.width / p.height / width, gaps: i })), ...rest.items] };
    })
    .reduce((best, one) => (one.cost < best.cost ? one : best));
}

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
            {inRows(a.photos.slice(0, SHOWN)).items.map((p) => (
              <li key={p.id} style={{ "--ratio": p.width / p.height, "--share": p.share, "--gaps": p.gaps }}>
                <Photo photo={p} alt={inLang(p.caption, lang)} sizes="(min-width: 640px) 60vw, 100vw" />
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
