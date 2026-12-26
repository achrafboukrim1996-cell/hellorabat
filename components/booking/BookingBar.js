"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toQuery } from "@/lib/booking";
import { Submit } from "../form";
import Fields, { Modes } from "./Fields";
import useBooking from "./useBooking";

// Dates and guests, then the list of apartments. The list page adds its own filters as children, and lets the dates empty.
export default function BookingBar({ t, locale, rtl, target, maxGuests, closeLabel, children }) {
  const router = useRouter();
  const onList = Boolean(children);
  const state = useBooking(maxGuests, onList);
  const [open, setOpen] = useState("");
  const [going, startGoing] = useTransition();
  const { booking, departure, update } = state;

  function submit(e) {
    e.preventDefault();
    if (!booking.from && !onList) return setOpen("from");
    if (booking.from && !departure) return setOpen("to");
    const query = new URLSearchParams(toQuery(booking));
    if (!booking.from) query.delete("mois");
    for (const [name, value] of new FormData(e.currentTarget)) if (value) query.set(name, value);
    startGoing(() => router.push(`${target}?${query}`));
  }

  return (
    <form className="bar" onSubmit={submit} aria-label={t.search}>
      <div className="bar-main">
        <Modes t={t} mode={booking.mode} onChange={(mode) => { setOpen(""); update({ mode }); }} />
        <Fields t={t} locale={locale} rtl={rtl} maxGuests={maxGuests} {...state} open={open} setOpen={setOpen} closeLabel={closeLabel} />
        <Submit pending={going} className="btn bar-btn">{t.search}</Submit>
      </div>
      {children}
    </form>
  );
}
