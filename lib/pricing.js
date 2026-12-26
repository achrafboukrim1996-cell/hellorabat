import { addDays, addMonths, nightsBetween, today, weekday } from "./dates";

// Used by the visitor's page for the live price and by the server for the real one, so both always agree.
const isWeekend = (night) => weekday(night) === 4 || weekday(night) === 5; // Friday and Saturday nights

export function nightPrice(apartment, night) {
  // Seasons may overlap: the most recently added one wins
  const season = apartment.seasons.findLast((s) => night >= s.first_day && night <= s.last_day);
  const { price, price_weekend } = season ?? apartment;
  return (isWeekend(night) && price_weekend) || price;
}

// null when the agency has not set the price needed for this stay
export function quote(apartment, from, to, months = 0) {
  const nights = nightsBetween(from, to);
  let stay = 0;
  if (months) {
    if (!apartment.price_month) return null;
    stay = months * apartment.price_month;
  } else {
    if (!apartment.price) return null;
    for (let i = 0; i < nights; i++) stay += nightPrice(apartment, addDays(from, i));
  }
  return { nights, stay, cleaning: apartment.cleaning, total: stay + apartment.cleaning };
}

export const lowestPrice = (apartment) => apartment.price && Math.min(apartment.price, ...apartment.seasons.filter((s) => s.last_day >= today()).map((s) => s.price));

// The whole number of months between two dates, or 0
function monthsBetween(from, to) {
  for (let n = 1; n <= 13; n++) if (addMonths(from, n) === to) return n;
  return 0;
}

// What a booking costs at other dates, without the cleaning. By the month only if it was a stay of whole months and still is.
export function stayFor(apartment, booking, from, to) {
  const months = apartment.price_month && monthsBetween(booking.check_in, booking.check_out) ? monthsBetween(from, to) : 0;
  return quote(apartment, from, to, months)?.stay ?? null;
}

/* Commissions. Amounts are in centimes and rates in hundredths (1050 is 10.50 % or 10.50 DH): whole numbers, never floats. */

// The most precise rate wins: this person in this apartment, then this person, then this apartment, then the default one
const level = (r) => (r.user_id ? 2 : 0) + (r.apartment_id ? 1 : 0);
export const pickRate = (rates, userId, apartmentId = null) =>
  rates.filter((r) => (!r.user_id || r.user_id === userId) && (!r.apartment_id || r.apartment_id === apartmentId)).sort((a, b) => level(b) - level(a))[0] ?? { rate_type: "percent", rate_value: 0 };

// Half a centime is rounded up
export function commissionOf({ rate_type, rate_value }, base) {
  if (rate_type === "fixed") return rate_value;
  const n = base * rate_value + 5000;
  return (n - (n % 10000)) / 10000;
}

// 16875 is "168,75" and 16800 is "168"
export function decimal(hundredths) {
  const n = Math.abs(hundredths);
  const rest = n % 100;
  return `${hundredths < 0 ? "-" : ""}${(n - rest) / 100}${rest ? `,${String(rest).padStart(2, "0")}` : ""}`;
}

export const rateText = (type, value, locale = "fr-FR") => (type === "percent" ? new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 2 }).format(`${value}e-4`) : centimes(value, locale));

// Dirhams are written "DH" in Morocco, whatever the language
// A full space between thousands: the narrow one that French uses almost disappears in large prices
const dirhams = (text, locale) => `${text.replace(/\u202f/g, "\u00a0")}\u00a0${locale.startsWith("ar") ? "درهم" : "DH"}`;
export const money = (amount, locale = "fr-FR") => dirhams(new Intl.NumberFormat(locale).format(amount), locale);
// The same for an amount in centimes, which are only written when there are some. In Arabic, the marks around a minus sign keep it on the left of its number.
export function centimes(amount, locale = "fr-FR") {
  const text = new Intl.NumberFormat(locale, { minimumFractionDigits: amount % 100 ? 2 : 0 }).format(`${amount}e-2`);
  return dirhams(amount < 0 && locale.startsWith("ar") ? `\u2066${text.replace(/[\u061c\u200e\u200f]/g, "")}\u2069` : text, locale);
}
