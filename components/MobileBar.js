"use client";
import Link from "./PageLink";
import { useEffect, useState } from "react";

// Phones only: keeps "book" within reach once the booking form has scrolled away.
export default function MobileBar({ title, text, link, label }) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setShow(!e.isIntersecting && e.boundingClientRect.bottom < 100));
    io.observe(document.querySelector("[data-booking]"));
    return () => io.disconnect();
  }, []);

  return (
    <div className={`mobile-bar ${show ? "is-on" : ""}`} inert={!show}>
      <p><strong>{title}</strong><span>{text}</span></p>
      <Link href={link} className="btn">{label}</Link>
    </div>
  );
}
