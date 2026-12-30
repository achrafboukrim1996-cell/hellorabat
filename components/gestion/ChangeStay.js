"use client";
import { useState } from "react";
import { isDate, nightsBetween } from "@/lib/dates";
import { isFree } from "@/lib/ical";
import { money, stayFor } from "@/lib/pricing";
import { Field } from "./ui";

// Other dates or another price for a booking. The price follows the dates until somebody types one: what is written in the field is what is saved.
// `taken` leaves out the nights of this booking. The server checks everything again.
export default function ChangeStay({ booking, apartment, taken }) {
  const [from, setFrom] = useState(booking.check_in);
  const [to, setTo] = useState(booking.check_out);
  const [typed, setTyped] = useState(null);

  const ready = isDate(from) && isDate(to) && to > from;
  const same = from === booking.check_in && to === booking.check_out;
  const stay = ready ? stayFor(apartment, booking, from, to) : null;
  const usual = stay === null ? null : stay + booking.cleaning;
  const price = typed ?? (same || !ready ? booking.total : usual ?? "");
  const free = ready && isFree(taken, from, to);

  return (
    <>
      <Field label="Arrivée" name="from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} required />
      <Field label="Départ" name="to" type="date" value={to} onChange={(e) => setTo(e.target.value)} required />
      <p className={`g-estimate ${ready && !free ? "is-taken" : ""}`} aria-live="polite">
        {!ready ? "Vérifiez les dates." : !free ? "Une partie de ces nuits est déjà prise." : (
          <>{nightsBetween(from, to)} nuits. {usual === null ? "Pas de prix pour ces dates sur le site, indiquez le prix total." : <>Prix du site : <strong>{money(usual)}</strong>{booking.cleaning > 0 && `, dont ${money(booking.cleaning)} de ménage`}.</>}</>
        )}
      </p>
      <Field label="Prix total, ménage compris" unit="DH" name="price" inputMode="numeric" value={price} onChange={(e) => setTyped(e.target.value)} hint={`Prix actuel : ${money(booking.total)}.`} required />
    </>
  );
}
