import nodemailer from "nodemailer";
import { labelled, plural } from "../booking";
import { formatDate } from "../dates";
import { getDict } from "../i18n";
import { centimes, money, rateText } from "../pricing";
import { site, siteUrl } from "../site";
import { href } from "../routes";
import { commissionLines, getPayment } from "./commissions";
import { get } from "./db";
import { linkOf, referralDays } from "./referral";
import { getSettings } from "./settings";

// SMTP_URL and MAIL_FROM come from .env.local. Without them the site works, but nobody receives an e-mail.
export const mailReady = () => Boolean(process.env.SMTP_URL && process.env.MAIL_FROM);

async function send(message) {
  if (!mailReady() || !message.to) return false;
  try {
    const transport = nodemailer.createTransport(process.env.SMTP_URL, { connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 12000 });
    await transport.sendMail({ from: process.env.MAIL_FROM, ...message });
    return true;
  } catch (error) {
    console.error("E-mail:", error.message);
    return false;
  }
}

const long = { weekday: "long", day: "numeric", month: "long", year: "numeric" };
export const bookingUrl = (b) => new URL(href(b.lang, `/reservation/${b.ref}?cle=${b.access_key}`), siteUrl).href;

const day = (date, locale) => formatDate(date, locale, long);

// The confirmation, in the guest's language. Sent by e-mail, and by the agency on WhatsApp.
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

  const [guestTold] = await Promise.all([
    send({ to: b.guest_email, replyTo: email || undefined, subject: `${getDict(b.lang).done.title}, ${b.apartment} (${b.ref})`, text: await guestText(b) }),
    send({ to: email, replyTo: b.guest_email || undefined, subject: `Nouvelle réservation ${b.ref} : ${b.apartment}`, text: agency }),
    mailReferrer(b),
  ]);
  return guestTold;
}

export async function mailContact({ name, contact, body }) {
  const { email } = await getSettings();
  return send({ to: email, replyTo: contact.includes("@") ? contact : undefined, subject: `Message de ${name}`, text: `${body}\n\n${name}\n${contact}` });
}

// Links to confirm an address or to choose a password. No name in it: whoever fills in the form could write anything there.
export function mailAccount(kind, to, lang, path) {
  const words = getDict(lang).account.mail;
  const { subject, text, after } = words[kind];
  return send({ to, subject: `${subject} | ${site.name}`, text: [words.hello, `${text}\n${new URL(href(lang, path), siteUrl).href}`, after, site.name].join("\n\n") });
}

/* ---------- affiliates, and commercials for the bookings and the payments ---------- */

// Nobody is written to at an address they have not confirmed. The team reads French.
const earner = (id) =>
  get(
    `SELECT u.id, u.email, u.role, u.code, u.active, CASE WHEN u.role = 'courtier' THEN a.lang ELSE 'fr' END AS lang FROM users u LEFT JOIN affiliates a ON a.user_id = u.id
     WHERE u.id = ? AND u.email IS NOT NULL AND (u.role <> 'courtier' OR a.email_verified_at IS NOT NULL)`,
    id,
  );
// Tells the owner whether an e-mail leaves
export const canWriteTo = async (id) => mailReady() && Boolean(await earner(id));

async function mailEarner(id, write) {
  const person = mailReady() && (await earner(id));
  if (!person) return false;
  const t = getDict(person.lang);
  const { subject, parts } = await write(t, (label, value) => labelled(label, value, t.locale), person);
  // Closed to whoever is suspended or has left, but what they are owed is still paid
  const space = person.active && { courtier: href(person.lang, "/affilie"), commercial: "/gestion/commissions" }[person.role];
  return send({
    to: person.email,
    replyTo: (await getSettings()).email || undefined,
    subject: `${subject} | ${site.name}`,
    text: [t.account.mail.hello, ...parts, space && `${t.affiliate.mail.space}\n${new URL(space, siteUrl).href}`, site.name].filter(Boolean).join("\n\n"),
  });
}

// The owner has just accepted them
export const mailOpened = (id) =>
  mailEarner(id, async (t, line, { code }) => {
    const w = t.affiliate;
    return { subject: w.mail.open.subject, parts: [`${w.mail.open.text}\n${linkOf(siteUrl, code)}`, w.linkNote.replace("{days}", plural(w.days, await referralDays(), t.locale))] };
  });

// A booking is counted for them. As in their space, the guest is only named when they made the booking themselves.
export const mailReferrer = async (b) =>
  Boolean(b.referrer_id) &&
  mailEarner(b.referrer_id, (t, line) => {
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
    return { subject: line(`${w.mail.booking.subject} ${b.ref}`, b.apartment), parts: [`${w.mail.booking.text}\n${lines.filter(Boolean).join("\n")}`, w.howDue] };
  });

// What was paid and for which bookings, with what was taken back. Never the bank details.
export async function mailPayment(id) {
  const payment = await getPayment(id);
  const paid = (await commissionLines(payment.user_id)).filter((l) => l.payment_id === payment.id);
  return mailEarner(payment.user_id, (t, line) => {
    const { mail: { paid: w }, methods, adjusted } = t.affiliate;
    const amount = centimes(payment.amount, t.locale);
    const facts = [
      line(w.amount, amount),
      line(w.day, formatDate(payment.paid_on, t.locale, { day: "numeric", month: "long", year: "numeric" })),
      line(w.method, methods[payment.method]),
      payment.reference && line(w.ref, payment.reference),
    ];
    const lines = paid.map((l) => `${line(`${w.line} ${l.ref}`, centimes(l.amount, t.locale))}${l.kind === "adjustment" ? ` (${adjusted[l.note]})` : ""}`);
    return { subject: line(w.subject, amount), parts: [`${w.text}\n${facts.filter(Boolean).join("\n")}`, lines.join("\n")] };
  });
}
