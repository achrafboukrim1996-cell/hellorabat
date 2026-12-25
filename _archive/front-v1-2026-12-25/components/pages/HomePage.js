import { facts } from "@/lib/facts";
import { getDict } from "@/lib/i18n";
import { photos } from "@/lib/photos";
import { href } from "@/lib/routes";
import { publicApartments } from "@/lib/server/apartments";
import BookingBar from "../booking/BookingBar";
import Carousel from "../Carousel";
import Hero from "../Hero";
import MobileBar from "../MobileBar";
import Opening from "../Opening";
import { AreaWalks, Closing, Faq, Panels } from "../Sections";

export default async function HomePage({ lang }) {
  const t = getDict(lang);
  const apartments = await publicApartments();
  const list = href(lang, "/appartements");
  const maxGuests = Math.max(2, ...apartments.map((a) => a.capacity));

  return (
    <>
      <Opening />
      <Hero t={t.hero}>
        <div className="hero-booking" data-booking>
          <BookingBar t={t.booking} locale={t.locale} rtl={t.dir === "rtl"} target={list} maxGuests={maxGuests} closeLabel={t.nav.close} />
        </div>
      </Hero>
      {apartments.length > 0 && (
        <Panels
          title={t.catalog.title}
          items={apartments.slice(0, 4).map((a) => ({ title: a.name, href: `${list}/${a.slug}`, photo: a.photos[0], lines: [a.district || a.city, facts(t, a)[0]] }))}
          more={apartments.length > 4 && { href: list, label: t.catalog.all }}
        />
      )}
      <Carousel title={t.services.title} prev={t.gallery.prev} next={t.gallery.next} items={t.services.items.map((it) => ({ ...it, photo: photos[it.photo], alt: "" }))} />
      <AreaWalks t={t} />
      <Faq title={t.faq.title} items={t.faq.items} />
      <Closing title={t.closing.title} button={t.closing.button} link={list} photo={photos.sejourJour} alt="" />
      <MobileBar title="HelloRabat" text={t.catalog.title} link={list} label={t.nav.book} />
    </>
  );
}
