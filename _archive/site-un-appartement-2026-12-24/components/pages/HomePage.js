import { channel, forChannel } from "@/lib/booking";
import { getDict } from "@/lib/i18n";
import { photos } from "@/lib/photos";
import { href } from "@/lib/routes";
import BookingBar from "../booking/BookingBar";
import Carousel from "../Carousel";
import Hero from "../Hero";
import Opening from "../Opening";
import { AreaWalks, Closing, Faq, Pair, Panels } from "../Sections";

export default function HomePage({ lang }) {
  const t = getDict(lang);
  const apartment = href(lang, "/appartement");
  const how = { q: t.faq.how.q, a: t.faq.how[channel] };

  return (
    <>
      <Opening />
      <Hero t={t.hero}>
        <div className="hero-booking" data-booking>
          <BookingBar t={forChannel(t.booking)} locale={t.locale} rtl={t.dir === "rtl"} target={apartment} closeLabel={t.nav.close} />
        </div>
      </Hero>
      <Panels title={t.rooms.title} items={t.rooms.items.filter((r) => r.lines)} alts={t.photos} link={apartment} />
      <Carousel title={t.extras.title} prev={t.extras.prev} next={t.extras.next} items={t.extras.items.map((it) => ({ ...it, photo: photos[it.photo], alt: t.photos[it.photo] }))} />
      <AreaWalks t={t} />
      <Pair
        items={[
          { photo: photos.passageCherif, title: t.place.passageCherif, alt: t.photos.passageCherif, position: "50% 0" },
          { photo: photos.immeuble, title: t.place.immeuble, alt: t.photos.immeuble },
        ]}
      />
      <Faq title={t.faq.title} items={[how, ...t.faq.items]} />
      <Closing title={t.closing.title} button={t.closing.button} link={`${apartment}#reserver`} photo={photos.sejourSoir} alt={t.photos.sejourSoir} />
    </>
  );
}
