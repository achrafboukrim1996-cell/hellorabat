import { addDays, nightsBetween, today, weekday } from "./dates";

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

export const commissionOf = (rate, stay) => Math.round(rate.rate_type === "percent" ? (stay * rate.rate_value) / 100 : rate.rate_value);

export const rateText = (type, value, locale) => (type === "percent" ? new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 2 }).format(value / 100) : money(value, locale));

// Dirhams are written "DH" in Morocco, whatever the language
export const money = (amount, locale = "fr-FR") => `${new Intl.NumberFormat(locale).format(amount)}\u00a0${locale.startsWith("ar") ? "درهم" : "DH"}`;
