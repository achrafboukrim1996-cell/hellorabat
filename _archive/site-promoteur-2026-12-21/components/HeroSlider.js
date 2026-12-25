"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight } from "./Icons";

export default function HeroSlider({ items }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const t = setTimeout(() => setI((x) => (x + 1) % items.length), 7000);
    return () => clearTimeout(t);
  }, [i, items.length]);
  const p = items[i];
  return (
    <section className="hero">
      {items.map((s, k) => (
        <div key={s.slug} className={`hero-slide ${k === i ? "active" : ""}`}>
          <img src={s.image} alt="" />
        </div>
      ))}

      <div className="hero-content">
        <div className="container">
          <span className="pill-tag label">{p.type}</span>
          <h1>{p.name}</h1>
          <p className="meta">
            {p.price && <>À partir de <b>{p.price}</b> {p.priceUnit}<br /></>}
            {p.surface}
          </p>
          <Link className="btn-discover label" href={`/projets/${p.slug}`}>
            Découvrir <span className="arrow"><ArrowRight /></span>
          </Link>
        </div>
      </div>

      <div className="hero-progress"><i style={{ left: `${(i / (items.length - 1)) * 100}%` }} /></div>
      <div className="hero-band" />
      <div className="hero-thumbs">
        {items.map((s, k) => (
          <button key={s.slug} className={`hero-thumb ${k === i ? "active" : ""}`} onClick={() => setI(k)} aria-label={s.name}>
            <img src={s.image} alt="" />
            <span className="label" style={{ fontSize: ".62rem" }}>{s.name}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
