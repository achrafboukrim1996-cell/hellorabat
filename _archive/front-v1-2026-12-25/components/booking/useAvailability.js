"use client";
import { useEffect, useState } from "react";

const none = [];
const requests = new Map(); // one call per apartment, shared by the calendar and the card, forgotten after a minute

function load(slug) {
  if (!requests.has(slug)) {
    const request = fetch(`/api/disponibilites?appartement=${encodeURIComponent(slug)}`)
      .then((res) => (res.ok ? res.json() : none))
      .catch(() => none);
    requests.set(slug, request);
    setTimeout(() => requests.delete(slug), 60000);
  }
  return requests.get(slug);
}

// Nights already taken in an apartment, as [first night, day it is free again) pairs
export default function useAvailability(slug, active) {
  const [blocked, setBlocked] = useState(none);

  useEffect(() => {
    if (!slug || !active) return;
    let alive = true;
    load(slug).then((data) => alive && setBlocked(data));
    return () => {
      alive = false;
    };
  }, [slug, active]);

  return blocked;
}
