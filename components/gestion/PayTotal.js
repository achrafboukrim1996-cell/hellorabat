"use client";
import { useEffect, useRef, useState } from "react";
import { centimes } from "@/lib/pricing";

// Adds up the commissions that are ticked, less what has to be taken back. The server refuses to pay another total than this one.
export default function PayTotal({ lines }) {
  const box = useRef(null);
  const [left, setLeft] = useState([]); // the ones not ticked

  useEffect(() => {
    const form = box.current.closest("form");
    const read = () => setLeft([...form.querySelectorAll('[name="line"]:not(:checked)')].map((i) => Number(i.value)));
    read();
    form.addEventListener("change", read);
    return () => form.removeEventListener("change", read);
  }, []);

  const total = lines.reduce((n, l) => (left.includes(l.id) ? n : n + l.amount), 0);
  return (
    <p ref={box} className="g-estimate g-total" aria-live="polite">
      <input type="hidden" name="expected" value={total} />
      {total < 0 ? <>Les retenues dépassent les commissions cochées de <strong>{centimes(-total)}</strong></> : <>Total à verser <strong>{centimes(total)}</strong></>}
    </p>
  );
}
