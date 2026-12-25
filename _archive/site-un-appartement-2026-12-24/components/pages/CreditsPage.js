import Image from "next/image";
import { getDict } from "@/lib/i18n";
import { credits, heroCredit, photos } from "@/lib/photos";

export default function CreditsPage({ lang }) {
  const t = getDict(lang);
  const c = t.credits;
  const line = (it) => (
    <p>
      {c.by} <bdi>{it.author}</bdi>, <a href={it.licenceUrl} rel="license noopener noreferrer" target="_blank" dir="ltr">{it.licence}</a>. <a href={it.url} rel="noopener noreferrer" target="_blank">{c.source}</a>
    </p>
  );

  return (
    <section className="credits">
      <h1 className="t-title">{c.title}</h1>
      <ul>
        <li>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <span className="credits-photo"><img src="/images/hero/tour-hassan-mobile.webp" alt="" loading="lazy" /></span>
          <div><h2>{c.heroTitle}</h2><p>{c.hero}</p>{line(heroCredit)}</div>
        </li>
        {credits.map((it) => (
          <li key={it.photo}>
            <span className="credits-photo"><Image src={photos[it.photo]} alt="" fill sizes="160px" /></span>
            <div><h2>{t.photos[it.photo]}</h2>{line(it)}</div>
          </li>
        ))}
      </ul>
      <p>{c.resized} {c.apartment}</p>
    </section>
  );
}
