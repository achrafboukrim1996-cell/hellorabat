"use client";
import { useEffect, useState } from "react";

const unknown = { synced: false, blocked: [] };
let request; // one call per visit, shared by every calendar

export default function useAvailability(active) {
  const [state, setState] = useState(unknown);

  useEffect(() => {
    if (!active) return;
    let alive = true;
    request ??= fetch("/api/disponibilites")
      .then((res) => (res.ok ? res.json() : unknown))
      .catch(() => unknown);
    request.then((data) => alive && setState(data));
    return () => {
      alive = false;
    };
  }, [active]);

  return state;
}
