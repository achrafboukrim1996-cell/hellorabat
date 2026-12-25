import { addMonths, formatDate, isDate, nightsBetween, today } from "./dates";
import { site } from "./site";

export const channel = site.whatsapp ? "whatsapp" : site.email ? "email" : "airbnb";

// The dictionaries carry one wording per channel; the pages only need the active one.
export const forChannel = (t) => ({ ...t, send: t.send[channel], after: t.after[channel], priceNote: t.priceNote[channel], unsynced: t.unsynced[channel] });

export const emptyBooking = { mode: "stay", from: "", to: "", months: 1, guests: site.maxGuests };

const clamp = (value, min, max) => Math.min(max, Math.max(min, Math.round(Number(value)) || min));

// Accepts anything (address bar, storage) and keeps only what makes sense today.
export function cleanBooking(raw) {
  const mode = raw.mode === "long" ? "long" : "stay";
  const from = isDate(raw.from) && raw.from >= today() ? raw.from : "";
  const to = mode === "stay" && from && isDate(raw.to) && raw.to > from ? raw.to : "";
  return {
    mode,
    from,
    to,
    months: clamp(raw.months ?? 1, 1, site.maxMonths),
    guests: clamp(raw.guests ?? site.maxGuests, 1, site.maxGuests),
  };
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

export function fromQuery(search) {
  const q = new URLSearchParams(search);
  if (!q.has("arrivee") && !q.has("mois")) return null;
  return cleanBooking({
    mode: q.has("mois") ? "long" : "stay",
    from: q.get("arrivee"),
    to: q.get("depart"),
    months: q.get("mois") ?? 1,
    guests: q.get("voyageurs") ?? site.maxGuests,
  });
}

export function plural(forms, n, locale) {
  const form = forms[new Intl.PluralRules(locale).select(n)] ?? forms.other;
  return form.replace("{n}", n);
}

const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? "");

const airbnbHosts = { fr: "https://fr.airbnb.com", en: "https://www.airbnb.com", es: "https://es.airbnb.com", ar: "https://ar.airbnb.com" };

export function airbnbUrl(lang, b) {
  const q = new URLSearchParams();
  const to = b && departureOf(b);
  if (b?.from && to) {
    q.set("check_in", b.from);
    q.set("check_out", to);
  }
  if (b) q.set("adults", b.guests);
  const query = q.toString();
  return `${airbnbHosts[lang]}/rooms/${site.airbnbId}${query ? `?${query}` : ""}`;
}

export const airbnbContactUrl = (lang) => `${airbnbHosts[lang]}/contact_host/${site.airbnbId}/send_message`;

export function messageUrl(text, subject) {
  if (channel === "whatsapp") return `https://wa.me/${site.whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
  return `mailto:${site.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
}

// Link behind the final "book" button
export function requestUrl(lang, locale, t, b) {
  if (channel === "airbnb") return airbnbUrl(lang, b);
  const to = departureOf(b);
  const long = { weekday: "long", day: "numeric", month: "long", year: "numeric" };
  const text = fill(t.request, {
    from: formatDate(b.from, locale, long),
    to: formatDate(to, locale, long),
    nights: plural(t.nights, nightsBetween(b.from, to), locale),
    guests: plural(t.guestCount, b.guests, locale),
  });
  return messageUrl(text, t.subject);
}
