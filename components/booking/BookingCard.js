"use client";
import { useState } from "react";
import { labelled, plural, toQuery } from "@/lib/booking";
import { priceIn } from "@/lib/currency";
import { formatRange } from "@/lib/dates";
import { isFree } from "@/lib/ical";
import { lowestPrice, money, quote } from "@/lib/pricing";
import ButtonLink from "../ButtonLink";
import Fields, { Modes } from "./Fields";
import useAvailability from "./useAvailability";
import useBooking from "./useBooking";

export default function BookingCard({ t, currency, locale, rtl, closeLabel, apartment, checkout, contact }) {
  const state = useBooking(apartment.capacity);
  const [open, setOpen] = useState("");
  const { booking, departure, nights, update } = state;
  const blocked = useAvailability(apartment.slug, nights > 0);
  const long = booking.mode === "long";

  // Dates from a shared link, or a long stay, can run over nights that are already taken
  const clash = nights > 0 && !isFree(blocked, booking.from, departure);
  const short = nights > 0 && nights < apartment.min_nights;
  const price = nights > 0 && !clash && !short ? quote(apartment, booking.from, departure, long ? booking.months : 0) : null;
  const priced = long ? apartment.price_month : apartment.price;
  const stay = nights ? plural(t.nights, nights, locale) : "";

  // The amount of the whole stay, when it is known
  const amount = price ? price.total : long && priced && !stay ? priced * booking.months : 0;

  const headline = () => {
    if (amount) return <p className="card-big">{priceIn(currency, amount, locale)}</p>;
    if (stay) return <p className="card-big">{stay}</p>;
    if (priced) return <p className="card-from">{t.from.replace("{price}", () => priceIn(currency, lowestPrice(apartment), locale))} <span>{t.perNight}</span></p>;
    return <p className="card-soft">{t.onRequest}</p>;
  };

  const note = () => {
    if (clash) return <strong>{t.clash}</strong>;
    if (short) return <strong>{plural(t.minimum, apartment.min_nights, locale)}</strong>;
    return priced ? t.payLater : t.onRequestNote;
  };

  const button = () => {
    if (!nights || clash) return <button type="button" className="btn" onClick={() => setOpen(booking.from && !clash ? "to" : "from")}>{long ? t.chooseArrival : t.chooseDates}</button>;
    if (short) return <button type="button" className="btn" onClick={() => setOpen(long ? "months" : "to")}>{t.chooseDates}</button>;
    if (price) return <ButtonLink href={`${checkout}?${toQuery(booking)}`}>{t.book}</ButtonLink>;
    return <ButtonLink href={`${contact}&${toQuery(booking)}`}>{t.ask}</ButtonLink>;
  };

  return (
    <div className="card" id="reserver">
      <Modes t={t} mode={booking.mode} onChange={(mode) => { setOpen(""); update({ mode }); }} />
      <div className="card-head">
        <p>{t.yourStay}</p>
        {headline()}
      </div>
      <p className="card-note" aria-live="polite">
        {nights > 0 && <>{formatRange(booking.from, departure, locale, { day: "numeric", month: "long", year: "numeric" })}{price && ` (${stay})`}<br /></>}
        {price?.cleaning > 0 && <>{labelled(t.cleaning, priceIn(currency, price.cleaning, locale), locale)}<br /></>}
        {amount > 0 && currency?.rate > 0 && <>{labelled(t.exact, money(amount, locale), locale)}<br /></>}
        {note()}
      </p>
      <Fields t={t} locale={locale} rtl={rtl} slug={apartment.slug} maxGuests={apartment.capacity} {...state} open={open} setOpen={setOpen} closeLabel={closeLabel} />
      {button()}
    </div>
  );
}
