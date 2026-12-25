import Image from "next/image";
import { airbnbUrl, forChannel } from "@/lib/booking";
import { getDict } from "@/lib/i18n";
import { photos, tour } from "@/lib/photos";
import { site, siteUrl } from "@/lib/site";
import BookingCard from "../booking/BookingCard";
import Gallery, { GalleryButton } from "../Gallery";
import { Check, Minus } from "../Icons";
import { AreaWalks, Pair } from "../Sections";

const absolute = (photo) => new URL(photo.src, siteUrl).href;

export default function ApartmentPage({ lang }) {
  const t = getDict(lang);
  const a = t.apartment;
  const allPhotos = <GalleryButton label={a.allPhotos.replace("{n}", tour.length)} className="link" />;
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "VacationRental",
    identifier: site.airbnbId,
    name: `${a.title}, ${site.name}`,
    description: a.intro,
    image: tour.slice(0, 12).map((id) => absolute(photos[id])),
    latitude: site.lat,
    longitude: site.lng,
    address: { "@type": "PostalAddress", streetAddress: "Passage Chérif, avenue Allal Ben Abdellah", addressLocality: "Rabat", addressCountry: "MA" },
    containsPlace: {
      "@type": "Accommodation",
      additionalType: "EntirePlace",
      occupancy: { "@type": "QuantitativeValue", value: site.maxGuests },
      numberOfBedrooms: 1,
      numberOfBathroomsTotal: 1,
      bed: [{ "@type": "BedDetails", numberOfBeds: 1, typeOfBed: "Double" }, { "@type": "BedDetails", numberOfBeds: 1, typeOfBed: "SofaBed" }],
      amenityFeature: ["wifi", "ac", "heating", "kitchen", "tv", "washerDryer", "elevator", "selfCheckinCheckout"].map((name) => ({ "@type": "LocationFeatureSpecification", name, value: true })),
    },
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <section className="cover">
        <Image src={photos.sejourJour} alt={t.photos.sejourJour} fill priority placeholder="blur" sizes="max(100vw, 110vh)" />
        <div className="cover-text">
          <h1 className="t-poster" lang="fr">{a.title}</h1>
          <ul>{a.facts.map((f) => <li key={f}>{f}</li>)}</ul>
          {allPhotos}
        </div>
      </section>

      <div className="detail">
        <aside className="detail-book" data-booking>
          <BookingCard lang={lang} t={forChannel(t.booking)} locale={t.locale} rtl={t.dir === "rtl"} closeLabel={t.nav.close} />
        </aside>

        <div className="detail-main">
          <p className="lead">{a.intro}</p>

          <section className="rooms">
            <h2 className="t-title">{a.rooms}</h2>
            <ul>
              {t.rooms.items.map((r) => (
                <li key={r.id} id={r.id}>
                  <div className="rooms-photo"><Image src={photos[r.photo]} alt={t.photos[r.photo]} fill placeholder="blur" sizes="(min-width: 1024px) 32vw, (min-width: 640px) 55vw, 100vw" /></div>
                  <div><h3 className="t-heading">{r.title}</h3><p>{r.text}</p></div>
                </li>
              ))}
            </ul>
          </section>

          <section className="lists">
            <div>
              <h2 className="t-heading">{a.included.title}</h2>
              <ul>{a.included.items.map((i) => <li key={i}><Check />{i}</li>)}</ul>
            </div>
            <div>
              <h2 className="t-heading">{a.excluded.title}</h2>
              <ul>{a.excluded.items.map((i) => <li key={i}><Minus />{i}</li>)}</ul>
              <h2 className="t-heading">{a.rules.title}</h2>
              <ul>{[...a.rules.items, a.rules.marriage].map((i) => <li key={i}><Minus />{i}</li>)}</ul>
            </div>
          </section>

          <p className="detail-links">
            {allPhotos}
            <a className="link" href={airbnbUrl(lang)} target="_blank" rel="noopener noreferrer">{a.reviews}</a>
          </p>
        </div>
      </div>

      <Pair
        items={[
          { photo: photos.sejourBureau, alt: t.photos.sejourBureau, position: "50% 70%" },
          { photo: photos.couloir, alt: t.photos.couloir, position: "50% 60%" },
        ]}
      />
      <AreaWalks t={t} />
      <Gallery title={a.title} closeLabel={t.nav.close} items={tour.map((id) => ({ photo: photos[id], caption: t.photos[id] }))} />
    </>
  );
}
