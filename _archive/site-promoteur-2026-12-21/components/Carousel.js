"use client";
import { useEffect, useRef, useState } from "react";
import { ChevL, ChevR } from "./Icons";

export default function Carousel({ children, resetKey }) {
  const ref = useRef(null);
  const [bar, setBar] = useState({ left: 0, width: 25 });

  const update = () => {
    const el = ref.current;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const width = Math.max(12, (el.clientWidth / el.scrollWidth) * 100);
    setBar({ width, left: max > 0 ? (el.scrollLeft / max) * (100 - width) : 0 });
  };
  useEffect(() => {
    ref.current?.scrollTo({ left: 0 });
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [resetKey]);

  const go = (dir) => {
    const el = ref.current;
    const card = el.firstElementChild;
    const step = card ? card.getBoundingClientRect().width + 16 : el.clientWidth;
    el.scrollBy({ left: dir * step, behavior: "smooth" });
  };

  return (
    <div>
      <div className="container car-ctrl">
        <div className="car-bar"><i style={{ left: `${bar.left}%`, width: `${bar.width}%` }} /></div>
        <button className="car-btn" onClick={() => go(-1)} aria-label="Précédent"><ChevL /></button>
        <button className="car-btn" onClick={() => go(1)} aria-label="Suivant"><ChevR /></button>
      </div>
      <div className="car-track" ref={ref} onScroll={update}>{children}</div>
    </div>
  );
}
