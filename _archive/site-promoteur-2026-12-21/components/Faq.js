"use client";
import { useState } from "react";
import { ArrowDown } from "./Icons";

export default function Faq({ items }) {
  const [open, setOpen] = useState(-1);
  return (
    <div className="container faq">
      {items.map((f, k) => (
        <div className={`faq-item ${open === k ? "open" : ""}`} key={k}>
          <button className="faq-q" onClick={() => setOpen(open === k ? -1 : k)} aria-expanded={open === k}>
            {f.q}<ArrowDown />
          </button>
          <div className="faq-a"><div><p>{f.a}</p></div></div>
        </div>
      ))}
    </div>
  );
}
