"use client";
import Image from "next/image";
import { useState } from "react";

// The photo covers its box, so a landscape one is drawn wider than the box itself
function sizesOf({ width, height }) {
  const ratio = Math.max(1, width / height);
  return `(min-width: 1024px) max(50vw, ${Math.round(980 * ratio)}px), ${Math.round(100 * ratio)}vw`;
}

// Places to walk to: pointing at a row shows its photo.
export default function Walks({ title, items, note, map }) {
  const [active, setActive] = useState(0);

  return (
    <section className="walks" id="quartier">
      <div className="walks-photos">
        {items.map((it, i) => (
          <Image key={it.title} src={it.photo} alt={i === active ? it.alt : ""} aria-hidden={i !== active} className={i === active ? "is-on" : ""} fill placeholder="blur" sizes={sizesOf(it.photo)} />
        ))}
      </div>
      <div className="walks-text">
        <h2 className="t-title">{title}</h2>
        <ul>
          {items.map((it, i) => (
            <li key={it.title}>
              <button type="button" aria-pressed={i === active} onClick={() => setActive(i)} onMouseEnter={() => setActive(i)} onFocus={() => setActive(i)}>
                <span className="walks-name">{it.title}</span>
                {it.time && <span className="walks-time">{it.time}</span>}
                <span className="walks-info">{it.text}</span>
              </button>
            </li>
          ))}
        </ul>
        {note && <p className="walks-note">{note}</p>}
        {map && <a className="link" href={map.href} target="_blank" rel="noopener noreferrer">{map.label}</a>}
      </div>
    </section>
  );
}
