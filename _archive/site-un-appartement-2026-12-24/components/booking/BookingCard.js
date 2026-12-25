"use client";
import { useState } from "react";
import { channel, plural, requestUrl } from "@/lib/booking";
import { formatRange } from "@/lib/dates";
import { isFree } from "@/lib/ical";
import { site } from "@/lib/site";
import Fields, { Modes } from "./Fields";
import useAvailability from "./useAvailability";
import useBooking from "./useBooking";

export default function BookingCard({ lang, t, locale, rtl, closeLabel }) {
  const state = useBooking();
  const [open, setOpen] = useState("");
  const { booking, departure, nights, update } = state;
  const { blocked } = useAvailability(nights > 0);
  // Dates from a shared link, or a long stay, can run over nights that are already taken
  const clash = nights > 0 && !isFree(blocked, booking.from, departure);
  const stay = nights ? plural(t.nights, nights, locale) : "";
  const money = (n) => new Intl.NumberFormat(locale, { style: "currency", currency: "MAD", maximumFractionDigits: 0 }).format(n);

  // Long stays are always quoted, a nightly rate would mislead
  const price = nights > 0 && !clash && booking.mode === "stay" ? site.pricePerNight : null;

  return (
    <div className="card" id="reserver">
      <Modes t={t} mode={booking.mode} onChange={(mode) => { setOpen(""); update({ mode }); }} />
      <div className="card-head">
        <p>{t.yourStay}</p>
        <p className={nights ? "card-big" : "card-soft"}>{price ? money(price * nights) : stay || t.priceByDate}</p>
      </div>
      <p className="card-note" aria-live="polite">
        {nights > 0 && <>{formatRange(booking.from, departure, locale, { day: "numeric", month: "long", year: "numeric" })}<br /></>}
        {price && <>{money(price)} × {stay}<br /></>}
        {clash ? <strong>{t.clash}</strong> : t.priceNote}
      </p>
      <Fields t={t} locale={locale} rtl={rtl} {...state} open={open} setOpen={setOpen} closeLabel={closeLabel} />
      {nights && !clash ? (
        <a className="btn" href={requestUrl(lang, locale, t, booking)} {...(channel !== "email" && { target: "_blank", rel: "noopener noreferrer" })}>{t.send}</a>
      ) : (
        <button type="button" className="btn" onClick={() => setOpen(booking.from && !clash ? "to" : "from")}>{booking.mode === "long" ? t.chooseArrival : t.chooseDates}</button>
      )}
      <p className="card-after">{t.after}</p>
    </div>
  );
}
