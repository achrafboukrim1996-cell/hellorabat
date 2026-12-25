"use client";
import { useEffect, useRef, useState } from "react";
import { cleanBooking, departureOf, emptyBooking, fromQuery, toQuery } from "@/lib/booking";
import { nightsBetween } from "@/lib/dates";

const KEY = "hellorabat-booking";

// Dates and guests, kept while the visitor moves around the site. The address bar wins over the saved choice.
export default function useBooking() {
  const [booking, setBooking] = useState(emptyBooking);
  const loaded = useRef(false);

  useEffect(() => {
    let saved = fromQuery(window.location.search);
    if (!saved) {
      try {
        saved = cleanBooking(JSON.parse(sessionStorage.getItem(KEY)) ?? {});
      } catch {
        saved = null;
      }
    }
    if (saved) setBooking(saved);
    loaded.current = true;
  }, []);

  useEffect(() => {
    if (!loaded.current || booking === emptyBooking) return;
    try {
      sessionStorage.setItem(KEY, JSON.stringify(booking));
    } catch {
      // private browsing: the choice simply is not remembered
    }
    // Dates in the address follow the new choice, so a reload never brings the old ones back
    const { search, hash } = window.location;
    if (fromQuery(search)) window.history.replaceState(null, "", `?${toQuery(booking)}${hash}`);
  }, [booking]);

  const to = departureOf(booking);
  return {
    booking,
    departure: to,
    nights: booking.from && to ? nightsBetween(booking.from, to) : 0,
    update: (patch) => setBooking((b) => ({ ...b, ...patch })),
  };
}
