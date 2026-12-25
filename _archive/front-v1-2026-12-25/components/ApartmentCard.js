import Link from "next/link";
import { labelled, plural } from "@/lib/booking";
import { facts, placeOf } from "@/lib/facts";
import { lowestPrice, money } from "@/lib/pricing";
import Photo from "./Photo";

// One apartment in the list. With dates, the price is the total for the stay.
export default function ApartmentCard({ t, apartment: a, link, price }) {
  const b = t.booking;
  const [people, beds] = facts(t, a);

  return (
    <li className="flat">
      <div className="flat-photo"><Photo photo={a.photos[0]} alt="" fill sizes="(min-width: 1024px) 32vw, (min-width: 640px) 48vw, 100vw" /></div>
      <h2><Link href={link} lang="fr">{a.name}</Link></h2>
      <p>{placeOf(a)}</p>
      <p>{people}</p>
      <p>{beds}</p>
      {price ? (
        <p className="flat-price"><strong>{money(price.total, t.locale)}</strong> {plural(b.nights, price.nights, t.locale)}{price.cleaning > 0 && <span>{labelled(b.cleaning, money(price.cleaning, t.locale), t.locale)}</span>}</p>
      ) : a.price ? (
        <p className="flat-price"><strong>{b.from.replace("{price}", money(lowestPrice(a), t.locale))}</strong> {b.perNight}</p>
      ) : (
        !a.airbnb_id && <p className="flat-price"><strong>{b.onRequest}</strong></p>
      )}
    </li>
  );
}
