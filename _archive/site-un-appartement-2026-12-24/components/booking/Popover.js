"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Close } from "../Icons";

// A panel floating next to its field, or a bottom sheet on phones. Mounted only while it is open.
export default function Popover({ title, closeLabel, align = "start", onClose, children }) {
  const ref = useRef(null);
  const close = useRef(onClose);
  close.current = onClose;
  const [sheet] = useState(() => window.matchMedia("(max-width: 767px)").matches);
  const [place, setPlace] = useState({ side: align, above: false, lift: 0 });

  // Below the field if there is room, else above it, else lifted just enough to stay on screen. Same idea sideways.
  useLayoutEffect(() => {
    if (sheet) return;
    const field = ref.current.parentElement.getBoundingClientRect();
    const { offsetWidth, offsetHeight } = ref.current;
    const rtl = document.documentElement.dir === "rtl";
    const room = rtl ? field.right : document.documentElement.clientWidth - field.left;
    const missing = offsetHeight + 12 - (window.innerHeight - field.bottom);
    const above = missing > 0 && field.top > offsetHeight + 12;
    setPlace({ side: room < offsetWidth + 8 ? "end" : align, above, lift: above ? 0 : Math.max(0, Math.min(missing, field.bottom - 12)) });
  }, [sheet, align]);

  useEffect(() => {
    const el = ref.current;
    const field = el.parentElement.querySelector('[aria-expanded="true"]');
    if (sheet) el.showModal();
    el.querySelector('[data-day][tabindex="0"], .round-btn:enabled')?.focus({ preventScroll: true });
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      close.current();
    };
    const onPointer = (e) => {
      if (!el.parentElement?.contains(e.target)) close.current();
    };
    document.addEventListener("keydown", onKey);
    if (!sheet) document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
      field?.focus({ preventScroll: true });
    };
  }, [sheet]);

  if (sheet) {
    return (
      <dialog
        ref={ref}
        className="sheet"
        aria-label={title}
        onCancel={(e) => {
          e.preventDefault();
          onClose();
        }}
        onClick={(e) => e.target === e.currentTarget && onClose()}
      >
        <div className="sheet-in">
          <div className="sheet-head">
            <p>{title}</p>
            <button type="button" className="icon-btn" onClick={onClose} aria-label={closeLabel}><Close /></button>
          </div>
          {children}
        </div>
      </dialog>
    );
  }

  return (
    <div ref={ref} role="dialog" aria-label={title} className={`pop pop-${place.side} ${place.above ? "pop-above" : ""}`} style={place.lift ? { marginTop: -place.lift } : undefined}>
      {children}
    </div>
  );
}
