"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toQuery } from "@/lib/booking";
import Fields, { Modes } from "./Fields";
import useBooking from "./useBooking";

// Home page bar: collects the dates, then hands over to the booking card on the apartment page.
export default function BookingBar({ t, locale, rtl, target, closeLabel }) {
  const router = useRouter();
  const state = useBooking();
  const [open, setOpen] = useState("");
  const { booking, departure, update } = state;

  function submit(e) {
    e.preventDefault();
    if (!booking.from) return setOpen("from");
    if (!departure) return setOpen("to");
    router.push(`${target}?${toQuery(booking)}#reserver`);
  }

  return (
    <form className="bar" onSubmit={submit} aria-label={t.book}>
      <Modes t={t} mode={booking.mode} onChange={(mode) => { setOpen(""); update({ mode }); }} />
      <div className="bar-row">
        <Fields t={t} locale={locale} rtl={rtl} {...state} open={open} setOpen={setOpen} closeLabel={closeLabel} />
        <button className="btn bar-btn">{t.book}</button>
      </div>
    </form>
  );
}
