import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { departureOf, fromQuery, labelled, toQuery } from "@/lib/booking";
import { priceIn } from "@/lib/currency";
import { nightsBetween } from "@/lib/dates";
import { getDict } from "@/lib/i18n";
import { money, quote } from "@/lib/pricing";
import { href } from "@/lib/routes";
import { publicApartment, syncIcal, takenNights } from "@/lib/server/apartments";
import { currentAffiliate } from "@/lib/server/auth";
import { visitorCurrency } from "@/lib/server/currency";
import CheckoutForm from "../CheckoutForm";
import PrivacyNote from "../PrivacyNote";
import StaySummary from "../StaySummary";

export default async function CheckoutPage({ lang, slug, search }) {
  const apartment = await publicApartment(slug);
  if (!apartment) notFound();

  const t = getDict(lang);
  const page = href(lang, `/appartements/${slug}`);
  const query = new URLSearchParams(Object.entries(search).filter(([, value]) => typeof value === "string"));
  const booking = fromQuery(query, apartment.capacity);
  const { from } = booking ?? {};
  const to = from && departureOf(booking);
  const months = booking?.mode === "long" ? booking.months : 0;
  const price = to && nightsBetween(from, to) >= apartment.min_nights && quote(apartment, from, to, months);
  if (!price) redirect(`${page}${booking ? `?${toQuery(booking)}` : ""}#reserver`);

  await syncIcal(apartment);
  const forGuest = (await currentAffiliate())?.status === "active";
  const words = forGuest ? { ...t.checkout, errors: { ...t.checkout.errors, name: t.affiliate.guestName } } : t.checkout;
  const currency = await visitorCurrency();
  const about = currency?.rate ? ` (≈ ${priceIn(currency, price.total, t.locale)})` : "";
  const taken = (await takenNights(apartment.id, from, to)).length > 0;

  return (
    <section className="checkout">
      <div>
        <h1 className="t-title">{forGuest ? t.affiliate.book : t.checkout.title}</h1>
        {forGuest && <p className="checkout-for">{t.affiliate.bookNote}</p>}
        {taken && <p className="checkout-taken" role="alert">{t.checkout.errors.taken}</p>}
        <CheckoutForm t={words} forGuest={forGuest} disabled={taken} total={`${labelled(t.booking.total, money(price.total, t.locale), t.locale)}${about}`} note={t.booking.payLater} hidden={{ slug, lang, from, to, months, guests: booking.guests, total: price.total, ...(forGuest && { agent: 1 }) }}><PrivacyNote lang={lang} /></CheckoutForm>
      </div>
      <StaySummary t={t} apartment={apartment} from={from} to={to} guests={booking.guests} {...price} currency={currency} times={{ in: apartment.check_in, out: apartment.check_out }}>
        <p className="summary-note">{t.booking.payLater}</p>
        <Link className="link" href={`${page}?${toQuery(booking)}#reserver`}>{t.checkout.change}</Link>
      </StaySummary>
    </section>
  );
}
