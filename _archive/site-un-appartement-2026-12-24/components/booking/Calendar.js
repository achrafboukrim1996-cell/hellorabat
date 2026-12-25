"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { addDays, addMonths, daysInMonth, formatDate, today, weekday } from "@/lib/dates";
import { isFree, isTaken } from "@/lib/ical";
import { ChevronNext, ChevronPrev } from "../Icons";

const HORIZON = 18; // months a visitor can look ahead
const monthOf = (date) => date.slice(0, 7);
const shift = (month, n) => monthOf(addMonths(`${month}-01`, n));

// single: only an arrival date. Otherwise the first click sets the arrival, the second the departure, and onStep says which is next.
export default function Calendar({ t, locale, rtl, from, to, single = false, asked, onStep, availability, onChange, onDone }) {
  const now = useMemo(today, []);
  const { blocked, synced } = availability;
  const step = !single && asked === "to" && from ? "to" : "from";
  const [cursor, setCursor] = useState((step === "to" && to) || from || now);
  const [hover, setHover] = useState("");
  const [count] = useState(() => (!single && window.matchMedia("(min-width: 768px)").matches ? 2 : 1));
  const [view, setView] = useState(() => {
    const start = monthOf(from || cursor);
    return monthOf(cursor) > shift(start, count - 1) ? shift(monthOf(cursor), 1 - count) : start;
  });
  const root = useRef(null);
  const focusCursor = useRef(false); // true after a move with the keyboard

  const first = monthOf(now);
  const last = shift(first, HORIZON);
  const months = Array.from({ length: count }, (_, i) => shift(view, i));

  useEffect(() => {
    if (!focusCursor.current) return;
    root.current.querySelector(`[data-day="${cursor}"]`)?.focus({ preventScroll: true });
    focusCursor.current = false;
  }, [cursor, view]);

  const closed = (day) => {
    if (day < now) return true;
    if (step === "to" && day > from) return !isFree(blocked, from, day);
    return isTaken(blocked, day);
  };

  function pick(day) {
    if (closed(day)) return;
    setCursor(day);
    setHover("");
    if (single) {
      onChange({ from: day });
      onDone();
    } else if (step === "to" && day > from) {
      onChange({ to: day });
      onDone();
    } else {
      onChange({ from: day, to: to > day && isFree(blocked, day, to) && step === "from" ? to : "" });
      onStep("to");
    }
  }

  function go(n) {
    const next = shift(view, n);
    if (next < first || next > last) return;
    setView(next);
    if (cursor < `${next}-01` || monthOf(cursor) > shift(next, count - 1)) setCursor(next === first ? now : `${next}-01`);
  }

  function onKeyDown(e) {
    const side = rtl ? -1 : 1;
    const moves = {
      ArrowRight: () => addDays(cursor, side),
      ArrowLeft: () => addDays(cursor, -side),
      ArrowDown: () => addDays(cursor, 7),
      ArrowUp: () => addDays(cursor, -7),
      PageDown: () => addMonths(cursor, 1),
      PageUp: () => addMonths(cursor, -1),
      Home: () => addDays(cursor, -weekday(cursor)),
      End: () => addDays(cursor, 6 - weekday(cursor)),
    };
    if (!moves[e.key] || !e.target.dataset.day) return;
    e.preventDefault();
    let next = moves[e.key]();
    if (next < now) next = now;
    if (monthOf(next) > last) return;
    focusCursor.current = true;
    setCursor(next);
    if (monthOf(next) < view) setView(monthOf(next));
    else if (monthOf(next) > months[count - 1]) setView(shift(monthOf(next), 1 - count));
  }

  const end = step === "to" && hover > from && !closed(hover) ? hover : to;
  const weekdays = Array.from({ length: 7 }, (_, i) => formatDate(addDays("2024-01-01", i), locale, { weekday: rtl ? "narrow" : "short" }).replace(".", ""));

  return (
    <div className="cal" ref={root} onKeyDown={onKeyDown}>
      <div className="cal-nav">
        <button type="button" className="icon-btn" onClick={() => go(-1)} disabled={view <= first} aria-label={t.prev}><ChevronPrev /></button>
        <button type="button" className="icon-btn" onClick={() => go(1)} disabled={view >= last} aria-label={t.next}><ChevronNext /></button>
      </div>
      <div className="cal-months" onMouseLeave={() => setHover("")}>
        {months.map((month) => (
          <div key={month} className="cal-month">
            <p className="cal-title" aria-live="polite">{formatDate(`${month}-01`, locale, { month: "long", year: "numeric" })}</p>
            <div className="cal-grid">
              {weekdays.map((d, i) => <span key={i} className="cal-wd" aria-hidden="true">{d}</span>)}
              {Array.from({ length: daysInMonth(month) }, (_, i) => {
                const day = `${month}-${String(i + 1).padStart(2, "0")}`;
                const off = closed(day);
                const taken = off && day >= now && isTaken(blocked, day);
                const isFrom = day === from;
                const isTo = !single && day === end;
                const inside = !single && from && end && day > from && day < end;
                const name = formatDate(day, locale, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
                const state = isFrom ? t.arrival : isTo && end === to ? t.departure : taken ? t.taken : "";
                return (
                  <button
                    key={day}
                    type="button"
                    data-day={day}
                    className={["day", off && "off", taken && "taken", isFrom && "edge", isTo && "edge", isFrom && end && "edge-from", isTo && from && "edge-to", inside && "inside", day === now && "now"].filter(Boolean).join(" ")}
                    style={i === 0 ? { gridColumnStart: weekday(day) + 1 } : undefined}
                    tabIndex={day === cursor ? 0 : -1}
                    aria-disabled={off || undefined}
                    aria-pressed={isFrom || (isTo && end === to)}
                    aria-label={state ? `${name}, ${state}` : name}
                    onClick={() => pick(day)}
                    onMouseEnter={() => setHover(day)}
                  >
                    <span>{i + 1}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
      <div className="cal-foot">
        <p>
          <strong aria-live="polite">{step === "to" ? t.pickTo : t.pickFrom}</strong>
          <span>{synced ? t.synced : t.unsynced}</span>
        </p>
        {from && (
          <button type="button" className="link" onClick={() => { onChange({ from: "", to: "" }); onStep("from"); }}>{t.clear}</button>
        )}
      </div>
    </div>
  );
}
