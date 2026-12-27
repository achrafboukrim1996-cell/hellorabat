import Link from "./PageLink";
import { labelled, plural } from "@/lib/booking";
import { priceIn } from "@/lib/currency";
import { facts, placeOf } from "@/lib/facts";
import { lowestPrice } from "@/lib/pricing";
import Photo from "./Photo";

// One apartment in a list, as a listing card. With dates, the price is the total for the stay.
export default function ApartmentCard({ t, apartment: a, link, price, currency, heading: Name = "h2", sizes = "(min-width: 1024px) 32vw, (min-width: 640px) 48vw, 100vw" }) {
  const b = t.booking;
  const money = (amount) => priceIn(currency, amount, t.locale);
  const [people, beds] = facts(t, a);

  return (
    <li className="flat">
      <div className="flat-photo"><Photo photo={a.photos[0]} alt="" fill sizes={sizes} /></div>
      <div className="flat-body">
        <p className="eyebrow">{placeOf(a)}</p>
        <Name className="flat-name"><Link href={link} lang="fr">{a.name}</Link></Name>
        <ul className="flat-facts">
          <li>{people}</li>
          {beds && <li>{beds}</li>}
        </ul>
        {price ? (
          <p className="flat-price"><strong>{money(price.total)}</strong> {plural(b.nights, price.nights, t.locale)}{price.cleaning > 0 && <span>{labelled(b.cleaning, money(price.cleaning), t.locale)}</span>}</p>
        ) : a.price ? (
          <p className="flat-price"><strong>{b.from.replace("{price}", () => money(lowestPrice(a)))}</strong> {b.perNight}</p>
        ) : (
          <p className="flat-price"><strong>{b.onRequest}</strong></p>
        )}
      </div>
    </li>
  );
}
