import Link from "next/link";
import { getDict } from "@/lib/i18n";
import { photos } from "@/lib/photos";
import { href } from "@/lib/routes";
import { publicApartments } from "@/lib/server/apartments";
import { visitorCurrency } from "@/lib/server/currency";
import ApartmentCard from "../ApartmentCard";
import BookingBar from "../booking/BookingBar";
import Hero from "../Hero";
import MobileBar from "../MobileBar";
import Opening from "../Opening";
import { AreaWalks, Closing, Faq, Values } from "../Sections";

export default async function HomePage({ lang }) {
  const t = getDict(lang);
  const [apartments, currency] = await Promise.all([publicApartments(), visitorCurrency()]);
  const list = href(lang, "/appartements");
  const maxGuests = Math.max(2, ...apartments.map((a) => a.capacity));
  const shown = apartments.slice(0, 6);
  // One apartment fills the row, two or four sit in pairs, the rest in threes
  const layout = shown.length === 1 ? "is-one" : shown.length === 2 || shown.length === 4 ? "is-two" : "";

  return (
    <>
      <Opening />
      <Hero t={t.hero}>
        <div className="hero-booking" data-booking>
          <BookingBar t={t.booking} locale={t.locale} rtl={t.dir === "rtl"} target={list} maxGuests={maxGuests} closeLabel={t.nav.close} />
        </div>
      </Hero>
      {shown.length > 0 && (
        <section className="collection">
          <div className="section-head">
            <h2 className="t-title">{t.catalog.title}</h2>
            <Link href={list} className="link">{t.catalog.all}</Link>
          </div>
          <ul className={`flats ${layout}`}>
            {shown.map((a) => (
              <ApartmentCard key={a.id} t={t} apartment={a} currency={currency} link={`${list}/${a.slug}`} heading="h3" {...(layout === "is-one" && { sizes: "(min-width: 900px) 60vw, 100vw" })} />
            ))}
          </ul>
        </section>
      )}
      <Values title={t.services.title} items={t.services.items.map((it) => ({ ...it, photo: photos[it.photo] }))} />
      <AreaWalks t={t} />
      <Faq title={t.faq.title} items={t.faq.items} />
      <Closing title={t.closing.title} button={t.closing.button} link={list} photo={photos.sejourJour} alt="" />
      <MobileBar title="HelloRabat" text={t.catalog.title} link={list} label={t.nav.book} />
    </>
  );
}
