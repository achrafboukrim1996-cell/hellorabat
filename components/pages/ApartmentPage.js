import { notFound } from "next/navigation";
import { priceIn } from "@/lib/currency";
import { getDict } from "@/lib/i18n";
import { facts, placeOf } from "@/lib/facts";
import { mapUrl } from "@/lib/places";
import { lowestPrice } from "@/lib/pricing";
import { href } from "@/lib/routes";
import { inLang, publicApartment } from "@/lib/server/apartments";
import { visitorCurrency } from "@/lib/server/currency";
import { site, siteUrl } from "@/lib/site";
import BookingCard from "../booking/BookingCard";
import Gallery, { GalleryButton } from "../Gallery";
import { Check, Minus } from "../Icons";
import MobileBar from "../MobileBar";
import Photo from "../Photo";
import { AreaWalks, Pair } from "../Sections";

const absolute = (path) => new URL(path, siteUrl).href;

function jsonLd(a, text) {
  const bed = (typeOfBed, numberOfBeds) => numberOfBeds > 0 && { "@type": "BedDetails", numberOfBeds, typeOfBed };
  return {
    "@context": "https://schema.org",
    "@type": "VacationRental",
    identifier: a.slug,
    name: `${a.name}, ${site.name}`,
    description: text,
    image: a.photos.slice(0, 12).map((p) => absolute(p.src)),
    ...(a.lat !== null && { latitude: a.lat, longitude: a.lng }),
    address: { "@type": "PostalAddress", streetAddress: a.address || undefined, addressLocality: a.city, addressCountry: "MA" },
    containsPlace: {
      "@type": "Accommodation",
      additionalType: "EntirePlace",
      occupancy: { "@type": "QuantitativeValue", value: a.capacity },
      numberOfBedrooms: a.bedrooms,
      numberOfBathroomsTotal: a.bathrooms,
      bed: [bed("Double", a.beds_double), bed("Single", a.beds_single), bed("SofaBed", a.beds_sofa)].filter(Boolean),
    },
  };
}

export default async function ApartmentPage({ lang, slug }) {
  const a = await publicApartment(slug);
  if (!a) notFound();

  const t = getDict(lang);
  const currency = await visitorCurrency();
  const words = t.apartment;
  const photos = a.photos.map((p) => ({ ...p, caption: inLang(p.caption, lang) }));
  const tiles = photos.slice(0, 5);
  const [lead, ...rest] = inLang(a.description, lang).split(/\n+/).filter(Boolean);
  const times = [a.check_in && words.checkIn.replace("{time}", a.check_in), a.check_out && words.checkOut.replace("{time}", a.check_out)].filter(Boolean);
  const rules = [...times, ...a.rules.map((r) => t.rules[r]).filter(Boolean)];
  const located = a.lat !== null && a.lng !== null;
  const forCard = Object.fromEntries(["slug", "capacity", "min_nights", "price", "price_weekend", "price_month", "cleaning", "seasons"].map((k) => [k, a[k]]));

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd(a, lead)).replace(/</g, "\\u003c") }} />
      <section className="cover">
        <div className="mosaic-box">
          {/* a row to swipe on phones, a mosaic of up to five photos on wider screens */}
          <ul className={`mosaic mosaic-${tiles.length}`}>
            {tiles.map((p, i) => (
              <li key={p.id}>
                <Photo photo={p} alt={p.caption} fill priority={i === 0} sizes={i === 0 ? "(min-width: 768px) 50vw, 100vw" : "(min-width: 768px) 25vw, 100vw"} />
                <GalleryButton className="mosaic-tile" tabIndex={-1} aria-hidden="true" />
              </li>
            ))}
          </ul>
          <GalleryButton className="mosaic-all" label={<span className="link">{words.allPhotos.replace("{n}", photos.length)}</span>} />
        </div>
        <div className="cover-text">
          <p className="eyebrow">{placeOf(a)}</p>
          <h1 className="t-poster" lang="fr">{a.name}</h1>
          <ul>{facts(t, a).map((f) => <li key={f}>{f}</li>)}</ul>
        </div>
      </section>

      <div className="detail">
        <aside className="detail-book" data-booking>
          <BookingCard
            t={t.booking}
            currency={currency}
            locale={t.locale}
            rtl={t.dir === "rtl"}
            closeLabel={t.nav.close}
            apartment={forCard}
            checkout={href(lang, `/reserver/${a.slug}`)}
            contact={href(lang, `/contact?appartement=${a.slug}`)}
          />
        </aside>

        <div className="detail-main">
          {lead && <p className="lead" dir="auto">{lead}</p>}
          {rest.length > 0 && <div className="prose">{rest.map((p) => <p key={p} dir="auto">{p}</p>)}</div>}

          {(a.amenities.length > 0 || rules.length > 0) && (
            <section className="lists">
              {a.amenities.length > 0 && (
                <div>
                  <h2 className="t-heading">{words.included}</h2>
                  <ul>{a.amenities.map((k) => t.amenities[k] && <li key={k}><Check />{t.amenities[k]}</li>)}</ul>
                </div>
              )}
              {rules.length > 0 && (
                <div>
                  <h2 className="t-heading">{words.good}</h2>
                  <ul>{rules.map((r) => <li key={r}><Minus />{r}</li>)}</ul>
                </div>
              )}
            </section>
          )}

          {located && (
            <section className="map">
              <h2 className="t-heading">{a.address || placeOf(a)}</h2>
              <iframe src={`https://maps.google.com/maps?q=${a.lat},${a.lng}&z=15&hl=${lang}&output=embed`} title={words.map} loading="lazy" referrerPolicy="no-referrer" />
              <a className="link" href={mapUrl(a)} target="_blank" rel="noopener noreferrer">{words.map}</a>
            </section>
          )}
        </div>
      </div>

      {photos.length > 7 && <Pair items={photos.slice(6, 8)} />}
      {located && <AreaWalks t={t} from={{ lat: a.lat, lng: a.lng }} />}
      <Gallery title={a.name} closeLabel={t.nav.close} photos={photos} />
      <MobileBar title={a.name} text={a.price ? t.booking.from.replace("{price}", () => priceIn(currency, lowestPrice(a), t.locale)) : placeOf(a)} link="#reserver" label={t.nav.book} />
    </>
  );
}
