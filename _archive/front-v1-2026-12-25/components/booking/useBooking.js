"use client";
import { useEffect, useRef, useState } from "react";
import { cleanBooking, departureOf, emptyBooking, fromQuery, toQuery } from "@/lib/booking";
import { nightsBetween } from "@/lib/dates";

const KEY = "hellorabat-booking";

// Dates and guests, kept while the visitor moves around the site. The address bar wins over the saved choice.
// addressOnly: for the list of apartments, where the form must say what the list really shows.
export default function useBooking(maxGuests, addressOnly = false) {
  const [booking, setBooking] = useState({ ...emptyBooking, guests: Math.min(emptyBooking.guests, maxGuests) });
  const touched = useRef(false);

  useEffect(() => {
    let saved = fromQuery(window.location.search, maxGuests);
    if (!saved && !addressOnly) {
      try {
        const stored = sessionStorage.getItem(KEY);
        saved = stored && cleanBooking(JSON.parse(stored), maxGuests);
      } catch {
        saved = null;
      }
    }
    if (!saved) return;
    touched.current = true;
    setBooking(saved);
  }, [maxGuests, addressOnly]);

  useEffect(() => {
    if (!touched.current) return;
    try {
      sessionStorage.setItem(KEY, JSON.stringify(booking));
    } catch {
      // private browsing: the choice simply is not remembered
    }
    // Dates in the address follow the new choice, so a reload never brings the old ones back
    const { search, hash } = window.location;
    if (addressOnly || !fromQuery(search, maxGuests)) return;
    const query = `?${toQuery(booking)}`;
    if (query !== search) window.history.replaceState(null, "", `${query}${hash}`);
  }, [booking, maxGuests, addressOnly]);

  const to = departureOf(booking);
  return {
    booking,
    departure: to,
    nights: booking.from && to ? nightsBetween(booking.from, to) : 0,
    update: (patch) => {
      touched.current = true;
      setBooking((b) => ({ ...b, ...patch }));
    },
  };
}
