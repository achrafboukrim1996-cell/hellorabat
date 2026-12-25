"use client";
import { useEffect, useRef, useState } from "react";
import { addMonths, isDate, nightsBetween } from "@/lib/dates";
import { isFree } from "@/lib/ical";
import { money, quote } from "@/lib/pricing";

// Tells the price and whether the nights are free while the form is being filled in, to answer a client on the phone.
// The server checks both again when the booking is saved.
export default function Estimate({ apartments }) {
  const line = useRef(null);
  const [asked, setAsked] = useState({});
  const [taken, setTaken] = useState({});

  useEffect(() => {
    const form = line.current.closest("form");
    const read = () => {
      const value = (name) => form.elements[name].value;
      const months = Number(value("months")) || 0;
      const from = value("from");
      setAsked({ id: Number(value("apartment")), from, months, to: months && isDate(from) ? addMonths(from, months) : value("to") });
    };
    read();
    form.addEventListener("input", read);
    return () => form.removeEventListener("input", read);
  }, []);

  const { id, from, to, months } = asked;
  const apartment = apartments.find((a) => a.id === id);
  const slug = apartment?.slug;
  const ready = apartment && isDate(from) && isDate(to) && to > from;

  useEffect(() => {
    if (!slug || !ready) return;
    let current = true;
    fetch(`/api/disponibilites?appartement=${slug}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((ranges) => current && setTaken((all) => ({ ...all, [slug]: ranges })))
      .catch(() => {});
    return () => { current = false; };
  }, [slug, ready]);

  const price = ready && quote(apartment, from, to, months);
  const free = taken[slug] ? isFree(taken[slug], from, to) : null;
  return (
    <p ref={line} className={`g-estimate ${free === false ? "is-taken" : ""}`} aria-live="polite">
      {!ready ? "Choisissez les dates pour voir le prix." : free === false ? "Ces nuits sont déjà prises." : (
        <>{nightsBetween(from, to)} nuits : <strong>{price ? money(price.total) : "pas de prix, indiquez le prix convenu"}</strong>{price?.cleaning > 0 && `, dont ${money(price.cleaning)} de ménage`}{free && ". Dates libres."}</>
      )}
    </p>
  );
}
