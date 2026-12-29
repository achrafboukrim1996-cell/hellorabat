import { labelled, plural, toQuery } from "../booking";
import { addDays, formatDate, formatRange, today } from "../dates";
import { getDict } from "../i18n";
import { centimes, money, pickRate, rateText } from "../pricing";
import { site, siteUrl } from "../site";
import { href } from "../routes";
import { HOURS } from "./accounts";
import { inLang, stayInfo } from "./apartments";
import { allRates, broughtIn, commissionLines, earnedIn, getPayment, methods, paymentsTo, sumOf } from "./commissions";
import { get, nowIso } from "./db";
import { forgetWaiting, mailReady, post, sendNow } from "./mailbox";
import { linkOf, referralDays } from "./referral";
import { getSettings, whatsappUrl } from "./settings";
import { compose } from "./templates";

export { mailReady };

const long = { weekday: "long", day: "numeric", month: "long", year: "numeric" };
const short = { day: "numeric", month: "long", year: "numeric" };
const day = (date, locale) => formatDate(date, locale, long);
const plainDay = (date, locale) => formatDate(date, locale, short);
const range = (from, to, locale) => formatRange(from, to, locale, short);
const page = (lang, path) => new URL(href(lang, path), siteUrl).href;

export const bookingUrl = (b) => page(b.lang, `/reservation/${b.ref}?cle=${b.access_key}`);

/* ---------- the designed e-mails: French or English, French for the other languages ---------- */

const written = (lang) => (lang === "en" ? "en" : "fr");
// "bonjour@site.ma" in "Name <bonjour@site.ma>"
const sender = () => /<([^>]+)>/.exec(process.env.MAIL_FROM)?.[1] ?? process.env.MAIL_FROM;

// One word made of letters, or nothing: whoever fills in a form could write anything there
export function firstName(name) {
  const word = name.trim().split(/\s+/)[0] ?? "";
  return /^[\p{L}\p{M}][\p{L}\p{M}'’-]{1,29}$/u.test(word) && !/^(mr|mme|mlle|mrs|ms|dr)$/i.test(word) ? word : "";
}

async function letter(template, lang, values) {
  const s = await getSettings();
  return compose(template, lang, {
    site_url: page(lang, "/"),
    search_url: page(lang, "/appartements"),
    asset_base_url: `${siteUrl}/emails`,
    whatsapp_url: s.whatsapp ? whatsappUrl(s.whatsapp) : page(lang, "/contact"),
    contact_email: s.email || sender(),
    company_address: s.legal_address,
    ...values,
  });
}

/* ---------- guests ---------- */

// The confirmation, in the guest's language, for WhatsApp and for the languages without a designed e-mail
export async function guestText(b) {
  const t = getDict(b.lang);
  const d = t.done;
  const { bank, whatsapp, phone } = await getSettings();
  const line = (label, value) => labelled(label, value, t.locale);

  return [
    d.hello.replace("{name}", b.guest_name),
    `${d.mailIntro} ${b.apartment}, ${b.city}`,
    [
      line(d.ref, b.ref),
      line(t.booking.arrival, `${day(b.check_in, t.locale)}${b.arrival_time ? `, ${b.arrival_time}` : ""}`),
      line(t.booking.departure, `${day(b.check_out, t.locale)}${b.departure_time ? `, ${b.departure_time}` : ""}`),
      line(t.booking.guests, b.guests),
      line(t.booking.total, money(b.total, t.locale)),
    ].join("\n"),
    b.payment === "cash" ? d.cash : [d.transfer, bank].filter(Boolean).join("\n"),
    `${d.follow}\n${bookingUrl(b)}`,
    [site.name, phone || whatsapp].filter(Boolean).join("\n"),
  ].join("\n\n");
}

// `mark` tells apart two events of the same kind on one booking. `more` gives what only this e-mail says.
async function toGuest(template, b, { mark, until } = {}, more = () => ({})) {
  const { email, phone, whatsapp, bank, ...settings } = await getSettings();
  const lang = written(b.lang);
  const t = getDict(lang);
  return post({ event: [template, b.id, mark].filter(Boolean).join(" "), to: b.guest_email, replyTo: email, booking: b.id, until }, async () =>
    letter(template, lang, {
      first_name: firstName(b.guest_name),
      booking_reference: b.ref,
      booking_url: bookingUrl(b),
      apartment_name: b.apartment,
      apartment_address: b.address && `${b.address}, ${b.city}`,
      check_in_date: plainDay(b.check_in, t.locale),
      check_out_date: plainDay(b.check_out, t.locale),
      check_in_time: b.arrival_time,
      check_out_time: b.departure_time,
      guests_label: plural(t.booking.guestCount, b.guests, t.locale),
      nights_label: plural(t.booking.nights, b.nights, t.locale),
      total_price: money(b.total, t.locale),
      amount_paid: b.paid ? money(b.total, t.locale) : null,
      amount_due: b.paid ? null : money(b.total, t.locale),
      payment_method: t.affiliate.methods[b.payment],
      payment_instructions: b.paid ? null : b.payment === "cash" ? t.done.cash : [t.done.transfer, bank].filter(Boolean).join("\n"),
      cancellation_policy: inLang({ fr: settings.policy_fr, en: settings.policy_en }, lang),
      host_phone: (phone || whatsapp).replace(/^\+212(\d)(\d\d)(\d\d)(\d\d)(\d\d)$/, "+212 $1 $2 $3 $4 $5"),
      ...(await more(t, lang)),
    }),
  );
}

// Nobody is told about a stay that is already over
export const canTellGuest = (b) => mailReady() && Boolean(b.guest_email) && b.check_out >= today();

export async function mailBooking(b) {
  const { email } = await getSettings();
  const agency = [
    `${b.apartment}, du ${day(b.check_in, "fr-FR")} au ${day(b.check_out, "fr-FR")} (${b.nights} nuits)`,
    `${b.guest_name}, ${b.guests} pers.\n${[b.guest_phone, b.guest_email].filter(Boolean).join("\n")}`,
    `Total : ${money(b.total)}, ${b.payment === "cash" ? "en espèces à l’arrivée" : "par virement"}`,
    b.referrer && `Apporteur : ${b.referrer}, commission ${centimes(b.fee)}`,
    b.note && `Message : ${b.note}`,
    new URL(`/gestion/reservations/${b.id}`, siteUrl).href,
  ].filter(Boolean).join("\n\n");

  const template = "clients/reservation-confirmee";
  const confirmation = written(b.lang) === b.lang
    ? toGuest(template, b)
    : post({ event: `${template} ${b.id}`, to: b.guest_email, replyTo: email, booking: b.id }, async () => ({ subject: `${getDict(b.lang).done.title}, ${b.apartment} (${b.ref})`, text: await guestText(b) }));
  const [guestTold] = await Promise.all([
    confirmation,
    post({ event: `agence/reservation ${b.id}`, to: email, replyTo: b.guest_email, booking: b.id }, () => ({ subject: `Nouvelle réservation ${b.ref} : ${b.apartment}`, text: agency })),
    mailReferrer(b),
  ]);
  if (b.check_in <= addDays(today(), 2)) await mailArrival(b); // too late to wait for the usual day
  return guestTold;
}

export const mailPaid = (b) => toGuest("clients/paiement-recu", b, { mark: b.total }, (t) => ({ payment_amount: money(b.total, t.locale), amount_due: money(0, t.locale) }));

// After a change, the site no longer knows what a guest who had already paid still owes: the owner reads it on their screen, and the e-mail does not guess
export async function mailChanged(before, b) {
  await Promise.all([
    canTellGuest(b) && toGuest("clients/reservation-modifiee", b, { mark: nowIso() }, (t) => ({
      previous_dates: before.check_in === b.check_in && before.check_out === b.check_out ? null : range(before.check_in, before.check_out, t.locale),
      previous_total: before.total === b.total ? null : money(before.total, t.locale),
    })),
    b.referrer_id && b.fee !== before.fee && toEarner(b.referrer_id, "affilies/reservation-modifiee", { id: b.id, mark: nowIso(), booking: b.id }, (space) => ({ ...commissionOf(b, space), previous_commission: centimes(before.fee) }), bookingWords("changed", b)),
  ]);
}

// `before` is the booking as it was. `byAgency`: HelloRabat cancels, with a reason and a refund when there are some.
export async function mailCancelled(before, { byAgency, reason, refund }) {
  await forgetWaiting(before.id);
  const paid = Boolean(before.fee_paid_on);
  await Promise.all([
    canTellGuest(before) && toGuest(byAgency ? "clients/annulation-hellorabat" : "clients/annulation-client", before, {}, (t, lang) => ({
      cancellation_date: plainDay(today(), t.locale),
      cancellation_reason: reason,
      refund_amount: refund ? money(refund, t.locale) : null,
      ...(byAgency && { search_url: page(lang, `/appartements?${toQuery({ mode: "stay", from: before.check_in, to: before.check_out, guests: before.guests })}`) }),
    })),
    before.referrer_id && before.fee > 0 && toEarner(before.referrer_id, paid ? "affilies/ajustement" : "affilies/reservation-annulee", { id: before.id, booking: before.id }, (space) => ({
      ...commissionOf(before, space),
      previous_commission: centimes(before.fee),
      adjustment_amount: centimes(-before.fee),
      cancellation_date: plainDay(today(), "fr-FR"),
    }), !paid && bookingWords("cancelled", before)),
  ]);
}

/* ---------- guests, on a chosen day (agenda.js) ---------- */

const wifi = ({ wifi_name, wifi_password }) => ({ wifi_name, wifi_password });

// Nothing leaves until the owner has written how to get in: the e-mail promises it
export async function mailArrival(b) {
  const info = await stayInfo(b.apartment_id);
  const place = b.lat !== null ? `${b.lat},${b.lng}` : b.address && `${b.address}, ${b.city}`;
  return Boolean(inLang(info.access, "en")) && toGuest("clients/avant-arrivee", b, { mark: b.check_in, until: b.check_in }, (t, lang) => ({
    ...wifi(info),
    access_instructions: inLang(info.access, lang),
    maps_url: place && `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(place)}`,
  }));
}

export const mailDuring = (b) => toGuest("clients/pendant-sejour", b, { mark: b.check_in, until: addDays(b.check_in, 1) }, async () => wifi(await stayInfo(b.apartment_id)));

// Its title is the hour of departure
export const mailLeaving = async (b) =>
  Boolean(b.departure_time) && toGuest("clients/avant-depart", b, { mark: b.check_out, until: addDays(b.check_out, -1) }, async (t, lang) => ({ check_out_instructions: inLang((await stayInfo(b.apartment_id)).leaving, lang) }));

// `again` is the only reminder. Every guest is asked, whatever they thought of the stay.
export async function mailReview(b, again = false) {
  const { google_review } = await getSettings();
  return Boolean(google_review) && toGuest(again ? "clients/relance-avis" : "clients/avis-google", b, { until: addDays(b.check_out, again ? 8 : 4) }, () => ({ google_review_url: google_review }));
}

/* ---------- the agency, and the links of the accounts ---------- */

export async function mailContact(id, { name, contact, body }) {
  const { email } = await getSettings();
  return post({ event: `agence/message ${id}`, to: email, replyTo: contact.includes("@") ? contact : "" }, () => ({ subject: `Message de ${name}`, text: `${body}\n\n${name}\n${contact}` }));
}

// Links to confirm an address or to choose a password. No name in it: whoever fills in the form could write anything there.
export async function mailAccount(kind, to, lang, path) {
  const url = page(lang, path);
  if (kind !== "known" && written(lang) === lang) {
    const hours = HOURS[kind === "password" ? "password" : "email"];
    const link_validity = lang === "en" ? `${hours} hour${hours > 1 ? "s" : ""}` : `${hours} heure${hours > 1 ? "s" : ""}`;
    return sendNow({ to, ...(await letter(kind === "password" ? "clients/mot-de-passe" : "clients/verification-email", lang, { first_name: "", link_validity, verification_url: url, reset_url: url })) });
  }
  const words = getDict(lang).account.mail;
  const { subject, text, after } = words[kind];
  return sendNow({ to, subject: `${subject} | ${site.name}`, text: [words.hello, `${text}\n${url}`, after, site.name].join("\n\n") });
}

/* ---------- affiliates, and commercials for the bookings and the payments ---------- */

// The team reads French
const earner = (id) =>
  get("SELECT u.id, u.name, u.email, u.role, u.code, u.active, CASE WHEN u.role = 'courtier' THEN a.lang ELSE 'fr' END AS lang FROM users u LEFT JOIN affiliates a ON a.user_id = u.id WHERE u.id = ? AND u.email IS NOT NULL", id);
// Tells the owner whether an e-mail leaves
export const canWriteTo = async (id) => mailReady() && Boolean(await earner(id));

// Where the buttons lead. Closed to whoever is suspended or has left, but what they are owed is still paid: then there is no button.
function spaceOf({ id, role, active, lang }) {
  if (!active) return { home: null, booking: () => null, payments: null, statement: () => null };
  const [team, own] = [(path) => new URL(path, siteUrl).href, page(lang, "/affilie")];
  return role === "courtier"
    ? { home: own, booking: () => `${own}#reservations`, payments: `${own}#paiements`, statement: (month) => team(`/affilie/releve?format=pdf&periode=${month}`) }
    : { home: team("/gestion/commissions"), booking: (bookingId) => team(`/gestion/reservations/${bookingId}`), payments: team("/gestion/commissions"), statement: (month) => team(`/gestion/export/commissions/${id}?format=pdf&periode=${month}`) };
}

// The designed e-mails are in French. `words` is the same news in the other languages, for the e-mails that had it before.
async function toEarner(userId, template, { id = userId, mark, booking }, values, words) {
  const person = mailReady() && (await earner(userId));
  if (!person) return false;
  return post({ event: [template, id, userId, mark].filter(Boolean).join(" "), to: person.email, replyTo: (await getSettings()).email, booking, user: userId }, async () => {
    const space = spaceOf(person);
    if (person.lang === "fr" || !words) return letter(template, "fr", { first_name: firstName(person.name), affiliate_dashboard_url: space.home, ...(await values(space, person)) });
    const t = getDict(person.lang);
    const { subject, parts } = await words(t, (label, value) => labelled(label, value, t.locale), person);
    return { subject: `${subject} | ${site.name}`, text: [t.account.mail.hello, ...parts, space.home && `${t.affiliate.mail.space}\n${space.home}`, site.name].filter(Boolean).join("\n\n") };
  });
}

// What a commission e-mail says of a booking. As in their space, the guest is only named when they made the booking themselves.
const commissionOf = (b, space) => ({
  booking_reference: b.ref,
  apartment_name: b.apartment,
  stay_dates: range(b.check_in, b.check_out, "fr-FR"),
  guest_name: b.created_by === b.referrer_id ? b.guest_name : null,
  commission_amount: centimes(b.fee),
  commission_rate: b.fee_type && rateText(b.fee_type, b.fee_value),
  commission_base: b.fee_type === "percent" ? money(b.stay_amount) : null,
  affiliate_booking_url: space.booking(b.id),
});

// The same news in the other languages. `news` is one of t.affiliate.mail.
const bookingWords = (news, b) => (t, line) => {
  const w = t.affiliate;
  const rate = b.fee_type === "percent" ? ` (${w.of.replace("{rate}", rateText("percent", b.fee_value, t.locale)).replace("{amount}", centimes(b.stay_amount * 100, t.locale))})` : "";
  const lines = [
    line(t.done.ref, b.ref),
    line(w.filter.flat, b.apartment),
    line(t.booking.arrival, day(b.check_in, t.locale)),
    line(t.booking.departure, day(b.check_out, t.locale)),
    b.created_by === b.referrer_id && line(w.mail.booking.guest, b.guest_name),
    line(w.mail.booking.commission, `${centimes(b.fee, t.locale)}${rate}`),
  ];
  return { subject: line(`${w.mail[news].subject} ${b.ref}`, b.apartment), parts: [`${w.mail[news].text}\n${lines.filter(Boolean).join("\n")}`, (news === "booking" || news === "changed") && w.howDue] };
};

// Their link and what they earn today
async function accountOf(space, { id, code }) {
  const rate = pickRate(await allRates(), id);
  return { affiliate_code: code, affiliate_link: linkOf(siteUrl, code), commission_rate: rate.rate_value ? rateText(rate.rate_type, rate.rate_value) : null, decision_reason: null };
}
async function accountWords(t, line, { id, code }) {
  const w = t.affiliate;
  const rate = pickRate(await allRates(), id);
  return {
    subject: w.mail.open.subject,
    parts: [`${w.mail.open.text}\n${linkOf(siteUrl, code)}`, rate.rate_value && line(w.rate, rateText(rate.rate_type, rate.rate_value, t.locale)), w.linkNote.replace("{days}", plural(w.days, await referralDays(), t.locale)), w.howDue],
  };
}

// Told once, when the account opens
export const mailWelcome = (id) => toEarner(id, "affilies/compte-valide", {}, accountOf, accountWords);

// The owner suspended them, or let them back in
export const mailDecision = (id, active) => toEarner(id, active ? "affilies/compte-reactive" : "affilies/compte-suspendu", { mark: nowIso() }, accountOf, active && accountWords);

export const mailRate = (id, before, after) =>
  toEarner(id, "affilies/taux-modifie", { mark: nowIso() }, () => ({ commission_rate: rateText(after.rate_type, after.rate_value), previous_rate: rateText(before.rate_type, before.rate_value), rate_effective_date: plainDay(today(), "fr-FR") }));

// A booking is counted for them
export const mailReferrer = async (b) =>
  Boolean(b.referrer_id) &&
  toEarner(b.referrer_id, "affilies/nouvelle-reservation", { id: b.id, booking: b.id }, (space) => commissionOf(b, space), bookingWords("booking", b));

// The stay is over: the commission is earned. `line` is one of commissionLines().
export const mailDue = (line) => {
  const b = { ...line, id: line.booking_id, fee: line.amount, fee_type: line.rate_type, fee_value: line.rate_value };
  return toEarner(line.user_id, "affilies/commission-due", { id: b.id, booking: b.id }, (space) => commissionOf(b, space), bookingWords("due", b));
};

// What was paid, never the bank details. The bookings it covers are behind the button.
export async function mailPayment(id) {
  const payment = await getPayment(id);
  const values = (space) => ({
    payout_amount: centimes(payment.amount),
    payout_date: plainDay(payment.paid_on, "fr-FR"),
    payout_method: methods[payment.method] ?? null,
    payout_reference: payment.reference,
    affiliate_payout_url: space.payments,
  });
  return toEarner(payment.user_id, "affilies/commission-payee", { id }, values, async (t, line) => {
    const { mail: { paid: w }, methods: means, adjusted } = t.affiliate;
    const amount = centimes(payment.amount, t.locale);
    const facts = [line(w.amount, amount), line(w.day, plainDay(payment.paid_on, t.locale)), line(w.method, means[payment.method]), payment.reference && line(w.ref, payment.reference)];
    const paid = (await commissionLines(payment.user_id)).filter((l) => l.payment_id === payment.id);
    const lines = paid.map((l) => `${line(`${w.line} ${l.ref}`, centimes(l.amount, t.locale))}${l.kind === "adjustment" ? ` (${adjusted[l.note]})` : ""}`);
    return { subject: line(w.subject, amount), parts: [`${w.text}\n${facts.filter(Boolean).join("\n")}`, lines.join("\n")] };
  });
}

// The month that has just ended ("2026-11"): its stays, what they earned and what was paid during it, then what is still to come.
// Nothing is sent to somebody who has nothing to read.
export async function mailMonth(userId, month) {
  const lines = await commissionLines(userId);
  const own = lines.filter((l) => l.check_out.startsWith(month));
  const { count, turnover } = broughtIn(own, userId);
  const [pending, due] = [sumOf(lines, "pending"), earnedIn(own)];
  const paid = (await paymentsTo(userId)).filter((p) => p.paid_on.startsWith(month)).reduce((n, p) => n + p.amount, 0);
  if (!count && !pending && !due && !paid) return false;
  return toEarner(userId, "affilies/releve-mensuel", { mark: month }, (space, { code }) => ({
    month_name: formatDate(`${month}-01`, "fr-FR", { month: "long", year: "numeric" }),
    month_bookings: String(count),
    month_revenue: centimes(turnover),
    commissions_pending: centimes(pending),
    commissions_due: centimes(due),
    commissions_paid: paid ? centimes(paid) : null,
    statement_url: space.statement(month),
    affiliate_link: linkOf(siteUrl, code),
  }));
}
