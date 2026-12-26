import Link from "next/link";
import { notFound } from "next/navigation";
import { getDict } from "@/lib/i18n";
import { href } from "@/lib/routes";
import { publicApartment } from "@/lib/server/apartments";
import { currentAffiliate } from "@/lib/server/auth";
import { getBookingByRef } from "@/lib/server/bookings";
import { visitorCurrency } from "@/lib/server/currency";
import { guestText, mailReady } from "@/lib/server/mail";
import { fullNumber, getSettings, whatsappUrl } from "@/lib/server/settings";
import SaveLink from "../SaveLink";
import ScrollTop from "../ScrollTop";
import StaySummary from "../StaySummary";

// The guest's own page. The address holds a secret key, so a reference alone shows nothing.
export default async function DonePage({ lang, reference, secret }) {
  const booking = typeof secret === "string" && (await getBookingByRef(reference, secret));
  if (!booking) notFound();

  const t = getDict(lang);
  const d = t.done;
  const [{ whatsapp, phone, bank }, apartment, currency] = await Promise.all([getSettings(), publicApartment(booking.slug), visitorCurrency()]);
  const open = booking.status === "confirmed";
  // The affiliate who booked for this guest sees how to pass it on, instead of what is written to the guest
  const affiliate = open && (await currentAffiliate());
  const forGuest = affiliate?.status === "active" && affiliate.id === booking.created_by;
  const mobile = fullNumber(booking.guest_phone);

  return (
    <section className="checkout">
      <ScrollTop />
      <div>
        <h1 className="t-title">{open ? d.title : d.cancelled}</h1>
        <p className="done-ref">{d.ref} <strong dir="ltr">{booking.ref}</strong></p>
        {forGuest && (
          <>
            <div className="prose"><p>{t.affiliate.passOn.replace("{name}", booking.guest_name)}</p></div>
            <p className="done-next">
              {mobile.replace(/\D/g, "").length > 9 && <a className="btn" href={whatsappUrl(mobile, await guestText(booking))} target="_blank" rel="noopener noreferrer">{t.affiliate.send}</a>}
              <SaveLink className="link" label={t.affiliate.guestLink} done={d.saved} title={`${d.title}, ${booking.apartment}`} />
              <Link className="link" href={href(lang, "/affilie")}>{t.affiliate.title}</Link>
            </p>
          </>
        )}
        {open && !forGuest && (
          <div className="prose">
            {!booking.paid && <p>{booking.payment === "cash" ? d.cash : d.transfer}</p>}
            {!booking.paid && booking.payment === "transfer" && bank && <p className="done-bank" dir="ltr">{bank}</p>}
            {mailReady() && booking.guest_email && <p>{d.mailed}</p>}
            <p>{d.keep}</p>
          </div>
        )}
        {open && !forGuest && (
          <p className="done-next">
            <SaveLink label={d.save} done={d.saved} title={`${d.title}, ${booking.apartment}`} />
            {apartment?.lat != null && <a className="link" href={`https://www.google.com/maps/dir/?api=1&destination=${apartment.lat},${apartment.lng}`} target="_blank" rel="noopener noreferrer">{d.directions}</a>}
          </p>
        )}
        <div className="done-help">
          <p className="t-heading">{d.help}</p>
          <p>
            {whatsapp && <a className="link" href={whatsappUrl(whatsapp, booking.ref)} target="_blank" rel="noopener noreferrer">{t.contact.whatsapp}</a>}
            {phone && <a className="link" href={`tel:${phone.replace(/[^\d+]/g, "")}`} dir="ltr">{phone}</a>}
            <Link className="link" href={href(lang, "/contact")}>{t.nav.contact}</Link>
          </p>
        </div>
      </div>
      <StaySummary
        t={t}
        apartment={apartment}
        name={booking.apartment}
        place={[booking.address, booking.city].filter(Boolean).join(", ")}
        from={booking.check_in}
        to={booking.check_out}
        nights={booking.nights}
        guests={booking.guests}
        stay={booking.stay_amount}
        cleaning={booking.cleaning}
        total={booking.total}
        currency={currency}
        times={{ in: booking.arrival_time, out: booking.departure_time }}
      />
    </section>
  );
}
