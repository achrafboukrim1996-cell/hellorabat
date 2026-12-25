"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

// Phones only: keeps "book" within reach once the booking form has scrolled away.
export default function MobileBar({ title, text, book }) {
  const path = usePathname();
  const [show, setShow] = useState(false);

  useEffect(() => {
    setShow(false);
    const form = document.querySelector("[data-booking]");
    if (!form) return;
    const io = new IntersectionObserver(([e]) => setShow(!e.isIntersecting && e.boundingClientRect.bottom < 100));
    io.observe(form);
    return () => io.disconnect();
  }, [path]);

  return (
    <div className={`mobile-bar ${show ? "is-on" : ""}`} inert={!show}>
      <p><strong>{title}</strong><span>{text}</span></p>
      <Link href={book.href} className="btn">{book.label}</Link>
    </div>
  );
}
