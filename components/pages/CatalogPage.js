import { after } from "next/server";
import { departureOf, fromQuery, plural, toQuery } from "@/lib/booking";
import { converted, symbols } from "@/lib/currency";
import { formatDate, nightsBetween } from "@/lib/dates";
import { getDict } from "@/lib/i18n";
import { quote } from "@/lib/pricing";
import { href } from "@/lib/routes";
import { busyApartments, publicApartments, syncIcal } from "@/lib/server/apartments";
import { visitorCurrency } from "@/lib/server/currency";
import ApartmentCard from "../ApartmentCard";
import BookingBar from "../booking/BookingBar";
import Link from "../PageLink";

const unique = (values) => [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr"));

export default async function CatalogPage({ lang, search }) {
  const t = getDict(lang);
  const c = t.catalog;
  const [all, currency] = await Promise.all([publicApartments(), visitorCurrency()]);
  after(() => Promise.all(all.map((a) => syncIcal(a))));

  const text = (name) => (typeof search[name] === "string" ? search[name] : "");
  const maxGuests = Math.max(2, ...all.map((a) => a.capacity));
  const query = new URLSearchParams(Object.entries(search).filter(([, value]) => typeof value === "string"));
  const booking = fromQuery(query, maxGuests);
  const from = booking?.from ?? "";
  const to = from && departureOf(booking);
  const [city, district, maxPrice] = [text("ville"), text("quartier"), Number(text("prix")) || 0];

  const busy = to ? await busyApartments(from, to) : new Set();
  const found = all
    .map((a) => ({ a, price: to ? quote(a, from, to, booking.mode === "long" ? booking.months : 0) : null }))
    .filter(({ a, price }) => {
      if (city && a.city !== city) return false;
      if (district && a.district !== district) return false;
      if (booking && a.capacity < booking.guests) return false;
      if (to && (busy.has(a.id) || nightsBetween(from, to) < a.min_nights)) return false;
      if (!maxPrice) return true;
      const perNight = price ? Math.round(price.stay / price.nights) : a.price;
      // Typed in the currency the visitor sees
      return perNight !== null && (currency?.rate ? converted(perNight, currency.rate) : perNight) <= maxPrice;
    });

  const list = href(lang, "/appartements");
  const cities = unique(all.map((a) => a.city));
  const districts = unique(all.filter((a) => !city || a.city === city).map((a) => a.district));
  const day = (date) => formatDate(date, t.locale, { day: "numeric", month: "long" });
  const select = (name, label, value, options, none) => (
    <label className="filter">
      <span>{label}</span>
      <select name={name} defaultValue={options.includes(value) ? value : ""}>
        <option value="">{none}</option>
        {options.map((o) => <option key={o}>{o}</option>)}
      </select>
    </label>
  );

  return (
    <section className="catalog">
      <h1 className="t-poster">{c.title}</h1>
      <BookingBar key={query.toString()} t={t.booking} locale={t.locale} rtl={t.dir === "rtl"} target={list} maxGuests={maxGuests} closeLabel={t.nav.close}>
        <div className="filters">
          {select("ville", c.city, city, cities, c.anyCity)}
          {select("quartier", c.district, district, districts, c.any)}
          <label className="filter"><span>{c.maxPrice} ({symbols[currency?.code ?? "MAD"]})</span><input type="number" name="prix" min="0" step={currency?.rate ? 5 : 50} inputMode="numeric" placeholder={c.anyPrice} defaultValue={maxPrice || ""} /></label>
        </div>
      </BookingBar>
      <p className="catalog-count" role="status">
        <strong>{plural(c.found, found.length, t.locale)}</strong>
        {to && <span>{c.free.replace("{from}", day(from)).replace("{to}", day(to))}</span>}
        {query.size > 0 && <Link href={list} className="link">{c.reset}</Link>}
      </p>
      {found.length ? (
        <ul className="flats">
          {found.map(({ a, price }) => <ApartmentCard key={a.id} t={t} apartment={a} price={price} currency={currency} link={`${list}/${a.slug}${to ? `?${toQuery(booking)}` : ""}`} />)}
        </ul>
      ) : (
        <div className="catalog-none"><p className="t-heading">{c.none}</p><p>{c.noneText}</p></div>
      )}
    </section>
  );
}
