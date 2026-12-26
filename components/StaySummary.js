import { labelled, plural } from "@/lib/booking";
import { priceIn } from "@/lib/currency";
import { formatDate } from "@/lib/dates";
import { money } from "@/lib/pricing";
import { placeOf } from "@/lib/facts";
import Photo from "./Photo";

// What is being booked, next to the form and on the confirmation page
export default function StaySummary({ t, apartment, name, place, from, to, nights, guests, stay, cleaning, total, currency, times = {}, children }) {
  const b = t.booking;
  const day = (date) => formatDate(date, t.locale, { weekday: "short", day: "numeric", month: "long", year: "numeric" });
  const rows = [
    [b.arrival, day(from), times.in],
    [b.departure, day(to), times.out],
    [b.guests, guests],
    [plural(b.nights, nights, t.locale), money(stay, t.locale)],
    cleaning > 0 && [b.cleaning, money(cleaning, t.locale)],
  ].filter(Boolean);

  return (
    <aside className="summary">
      {apartment && <div className="summary-photo"><Photo photo={apartment.photos[0]} alt="" fill sizes="(min-width: 1024px) 420px, 100vw" /></div>}
      <div className="summary-in">
        <h2 className="t-heading" lang="fr">{name ?? apartment.name}</h2>
        <p>{place ?? placeOf(apartment)}</p>
        <dl>
          {rows.map(([label, value, more]) => <div key={label}><dt>{label}</dt><dd>{value}{more && <small>{more}</small>}</dd></div>)}
          <div className="summary-total"><dt>{b.total}</dt><dd>{money(total, t.locale)}{currency?.rate > 0 && <small>≈ {priceIn(currency, total, t.locale)}</small>}</dd></div>
        </dl>
        {children}
      </div>
    </aside>
  );
}
