import { money } from "./pricing";

// Prices are set, booked and paid in dirhams. The other currencies only help a visitor to read them.
export const symbols = { MAD: "DH", EUR: "€", USD: "$" };
export const CURRENCY_COOKIE = "hellorabat-devise";

// `rate` is what one dirham is worth in millionths of the currency: whole numbers, never floats
export function converted(amount, rate) {
  const n = amount * rate + 500000;
  return (n - (n % 1000000)) / 1000000;
}

// `currency` is { code, rate }, from the server. Without it, or in dirhams, the exact price.
export function priceIn(currency, amount, locale) {
  if (!currency?.rate) return money(amount, locale);
  const text = new Intl.NumberFormat(locale).format(converted(amount, currency.rate)).replace(/\u202f/g, "\u00a0");
  return locale.startsWith("en") ? `${symbols[currency.code]}${text}` : `${text}\u00a0${symbols[currency.code]}`;
}

// Europe and the countries whose money follows the euro
const euro = new Set("AD AL AT AX BA BE BG BL CH CY CZ DE DK EE ES FI FO FR GB GF GG GI GL GP GR HR HU IE IM IS IT JE LI LT LU LV MC MD ME MF MK MQ MT NC NL NO PF PL PM PT RE RO RS SE SI SK SM TF UA VA WF XK YT DZ TN MR BF BJ CF CG CI CM GA GN GQ GW KM ML NE SN TD TG".split(" "));
export const currencyOf = (country) => (country === "MA" || country === "EH" ? "MAD" : euro.has(country) ? "EUR" : "USD");
