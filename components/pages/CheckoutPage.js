import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { departureOf, fromQuery, labelled, toQuery } from "@/lib/booking";
import { nightsBetween } from "@/lib/dates";
import { getDict } from "@/lib/i18n";
import { money, quote } from "@/lib/pricing";
import { href } from "@/lib/routes";
import { publicApartment, syncIcal, takenNights } from "@/lib/server/apartments";
import CheckoutForm from "../CheckoutForm";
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
  const taken = (await takenNights(apartment.id, from, to)).length > 0;

  return (
    <section className="checkout">
      <div>
        <h1 className="t-title">{t.checkout.title}</h1>
        {taken && <p className="checkout-taken" role="alert">{t.checkout.errors.taken}</p>}
        <CheckoutForm t={t.checkout} disabled={taken} total={labelled(t.booking.total, money(price.total, t.locale), t.locale)} note={t.booking.payLater} hidden={{ slug, lang, from, to, months, guests: booking.guests, total: price.total }} />
      </div>
      <StaySummary t={t} apartment={apartment} from={from} to={to} guests={booking.guests} {...price} times={{ in: apartment.check_in, out: apartment.check_out }}>
        <p className="summary-note">{t.booking.payLater}</p>
        <Link className="link" href={`${page}?${toQuery(booking)}#reserver`}>{t.checkout.change}</Link>
      </StaySummary>
    </section>
  );
}
