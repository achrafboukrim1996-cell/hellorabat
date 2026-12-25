import { addMonths, isDate, today } from "./dates";

export const MAX_MONTHS = 12;
export const emptyBooking = { mode: "stay", from: "", to: "", months: 1, guests: 2 };

const clamp = (value, min, max) => Math.min(max, Math.max(min, Math.round(Number(value)) || min));

// Accepts anything (address bar, storage) and keeps only what makes sense today.
export function cleanBooking(raw, maxGuests) {
  const mode = raw.mode === "long" ? "long" : "stay";
  const from = isDate(raw.from) && raw.from >= today() ? raw.from : "";
  const to = mode === "stay" && from && isDate(raw.to) && raw.to > from ? raw.to : "";
  return { mode, from, to, months: clamp(raw.months ?? 1, 1, MAX_MONTHS), guests: clamp(raw.guests ?? emptyBooking.guests, 1, maxGuests) };
}

export const departureOf = (b) => (b.mode === "long" ? b.from && addMonths(b.from, b.months) : b.to);

export function toQuery(b) {
  const q = new URLSearchParams();
  if (b.from) q.set("arrivee", b.from);
  if (b.mode === "long") q.set("mois", b.months);
  else if (b.to) q.set("depart", b.to);
  q.set("voyageurs", b.guests);
  return q.toString();
}

export function fromQuery(search, maxGuests) {
  const q = new URLSearchParams(search);
  if (!q.has("arrivee") && !q.has("mois") && !q.has("voyageurs")) return null;
  return cleanBooking(
    { mode: q.has("mois") ? "long" : "stay", from: q.get("arrivee"), to: q.get("depart"), months: q.get("mois") ?? 1, guests: q.get("voyageurs") ?? emptyBooking.guests },
    maxGuests,
  );
}

export function plural(forms, n, locale) {
  const form = forms[new Intl.PluralRules(locale).select(n)] ?? forms.other;
  return form.replace("{n}", n);
}

// French puts a space before the colon
export const labelled = (label, value, locale) => `${label}${locale.startsWith("fr") ? "\u00a0:" : ":"} ${value}`;

const airbnbHosts = { fr: "https://fr.airbnb.com", en: "https://www.airbnb.com", es: "https://es.airbnb.com", ar: "https://ar.airbnb.com" };

export function airbnbUrl(lang, id, b) {
  const q = new URLSearchParams({ check_in: b.from, check_out: departureOf(b), adults: b.guests });
  return `${airbnbHosts[lang]}/rooms/${id}?${q}`;
}
