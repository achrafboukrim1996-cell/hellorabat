"use client";
import { formatDate } from "@/lib/dates";
import { MAX_MONTHS, plural } from "@/lib/booking";
import { Minus, Plus } from "../Icons";
import Calendar from "./Calendar";
import Popover from "./Popover";
import useAvailability from "./useAvailability";

function Field({ label, value, placeholder, open, onClick }) {
  return (
    <button type="button" className="field" aria-haspopup="dialog" aria-expanded={open} onClick={onClick}>
      <span className="field-label">{label}</span>
      <span className={value ? "field-value" : "field-value is-empty"}>{value || placeholder}</span>
    </button>
  );
}

function Stepper({ t, label, hint, value, text, min, max, onChange, onDone }) {
  return (
    <div className="stepper">
      <div className="stepper-row">
        <p><strong>{label}</strong><span>{hint}</span></p>
        <button type="button" className="round-btn" onClick={() => onChange(value - 1)} disabled={value <= min} aria-label={`${t.less}, ${label}`}><Minus /></button>
        <output aria-label={text}>{value}</output>
        <button type="button" className="round-btn" onClick={() => onChange(value + 1)} disabled={value >= max} aria-label={`${t.more}, ${label}`}><Plus /></button>
      </div>
      <button type="button" className="btn btn-small" onClick={onDone}>{t.done}</button>
    </div>
  );
}

// Arrival, departure (or length for a long stay) and guests. `open` names the field whose panel is showing.
export default function Fields({ t, locale, rtl, slug, maxGuests, booking, departure, update, open, setOpen, closeLabel }) {
  const long = booking.mode === "long";
  const short = (d) => formatDate(d, locale, { weekday: "short", day: "numeric", month: "short" });
  const toggle = (name) => setOpen(open === name ? "" : name);
  const close = () => setOpen("");
  const calendarOpen = open === "from" || open === "to";
  const blocked = useAvailability(slug, calendarOpen);

  return (
    <div className="fields">
      <div className="fields-dates">
        <Field label={t.arrival} value={booking.from && short(booking.from)} placeholder={t.addDate} open={open === "from"} onClick={() => toggle("from")} />
        {!long && <Field label={t.departure} value={booking.to && short(booking.to)} placeholder={t.addDate} open={open === "to"} onClick={() => toggle(booking.from ? "to" : "from")} />}
        {calendarOpen && (
          <Popover title={long ? t.arrival : t.dates} closeLabel={closeLabel} onClose={close}>
            <Calendar
              t={t}
              locale={locale}
              rtl={rtl}
              from={booking.from}
              to={long ? "" : booking.to}
              single={long}
              asked={open}
              onStep={setOpen}
              blocked={blocked}
              note={slug && t.synced}
              onChange={update}
              onDone={close}
            />
          </Popover>
        )}
        {long && (
          <div className="fields-one">
            <Field label={t.duration} value={plural(t.months, booking.months, locale)} open={open === "months"} onClick={() => toggle("months")} />
            {open === "months" && (
              <Popover title={t.duration} closeLabel={closeLabel} onClose={close}>
                <Stepper
                  t={t}
                  label={t.duration}
                  hint={departure ? t.durationHint.replace("{date}", formatDate(departure, locale, { day: "numeric", month: "long", year: "numeric" })) : plural(t.months, booking.months, locale)}
                  text={plural(t.months, booking.months, locale)}
                  value={booking.months}
                  min={1}
                  max={MAX_MONTHS}
                  onChange={(months) => update({ months })}
                  onDone={close}
                />
              </Popover>
            )}
          </div>
        )}
      </div>
      <div className="fields-one fields-guests">
        <Field label={t.guests} value={plural(t.guestCount, booking.guests, locale)} open={open === "guests"} onClick={() => toggle("guests")} />
        {open === "guests" && (
          <Popover title={t.guests} closeLabel={closeLabel} align="end" onClose={close}>
            <Stepper
              t={t}
              label={t.guests}
              hint={plural(t.guestsHint, maxGuests, locale)}
              text={plural(t.guestCount, booking.guests, locale)}
              value={booking.guests}
              min={1}
              max={maxGuests}
              onChange={(guests) => update({ guests })}
              onDone={close}
            />
          </Popover>
        )}
      </div>
    </div>
  );
}

export function Modes({ t, mode, onChange }) {
  return (
    <div className="modes" role="group" aria-label={t.kind}>
      {[["stay", t.stay], ["long", t.long]].map(([value, label]) => (
        <button key={value} type="button" aria-pressed={mode === value} onClick={() => onChange(value)}><span>{label}</span></button>
      ))}
    </div>
  );
}
