import nodemailer from "nodemailer";
import { labelled } from "../booking";
import { formatDate } from "../dates";
import { getDict } from "../i18n";
import { centimes, money } from "../pricing";
import { site, siteUrl } from "../site";
import { href } from "../routes";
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
