"use client";
import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { Arrow, ArrowBack } from "./Icons";

export default function Carousel({ title, prev, next, items }) {
  const list = useRef(null);
  const [edge, setEdge] = useState({ start: true, end: false });

  useEffect(() => {
    const el = list.current;
    const on = () => {
      const x = Math.abs(el.scrollLeft); // negative in right-to-left pages
      setEdge({ start: x < 8, end: x + el.clientWidth > el.scrollWidth - 8 });
    };
    on();
    el.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    return () => {
      el.removeEventListener("scroll", on);
      window.removeEventListener("resize", on);
    };
  }, []);

  const move = (n) => {
    const el = list.current;
    const step = el.children[1].getBoundingClientRect().left - el.children[0].getBoundingClientRect().left;
    el.scrollBy({ left: step * n, behavior: "smooth" });
  };

  return (
    <section className="carousel">
      <div className="carousel-head">
        <h2 className="t-title">{title}</h2>
        <div className="carousel-arrows">
          <button type="button" className="icon-btn" onClick={() => move(-1)} disabled={edge.start} aria-label={prev}><ArrowBack /></button>
          <button type="button" className="icon-btn" onClick={() => move(1)} disabled={edge.end} aria-label={next}><Arrow /></button>
        </div>
      </div>
      <ul className="carousel-list" ref={list} tabIndex={0} aria-label={title}>
        {items.map((it) => (
          <li key={it.title}>
            <div className="carousel-photo">
              <Image src={it.photo} alt={it.alt} fill placeholder="blur" sizes="(min-width: 1024px) 27vw, (min-width: 640px) 42vw, 72vw" />
            </div>
            <h3>{it.title}</h3>
            <p><span>{it.left}</span><span>{it.right}</span></p>
          </li>
        ))}
      </ul>
    </section>
  );
}
