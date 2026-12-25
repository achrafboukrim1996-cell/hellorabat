"use server";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { href, langs } from "@/lib/routes";
import { publicApartment } from "@/lib/server/apartments";
import { choosePassword, clientByEmail, confirmEmail, emailOk, forgotPassword, MIN_PASSWORD, newLink, signUp } from "@/lib/server/accounts";
import { clientIp, currentClient, logIn, logOut, openSession, tooMany } from "@/lib/server/auth";
import { createBooking } from "@/lib/server/bookings";
import { get, nowIso, run } from "@/lib/server/db";
import { mailAccount, mailBooking, mailContact, mailReady } from "@/lib/server/mail";
import { REFERRAL_COOKIE } from "@/lib/server/referral";

const reader = (data) => (name, max) => String(data.get(name) ?? "").trim().slice(0, max);
const langFrom = (value) => (langs.includes(value) ? value : "fr");

// Both return a key of the dictionary when something is wrong
export async function reserve(_, data) {
  const field = reader(data);
  const [name, email, phone] = [field("name", 120), field("email", 160), field("phone", 40)];
  if (name.length < 2) return "name";
  if (phone.replace(/\D/g, "").length < 8) return "phone";
  if (email && !emailOk(email)) return "email";
  if (field("website", 10) || tooMany(`booking ${await clientIp()}`, 8, 30)) return "busy";

  const lang = langFrom(field("lang", 5));
  const apartment = await publicApartment(field("slug", 200));
  if (!apartment) return "gone";
  const months = Number(field("months", 3));
  if (!Number.isInteger(months) || months < 0 || months > 12) return "dates";

  const code = (await cookies()).get(REFERRAL_COOKIE)?.value;
  const referrer = code && (await get("SELECT id FROM users WHERE code = ?", code));
  const { booking, error } = await createBooking({
    apartmentId: apartment.id,
    from: field("from", 10),
    to: field("to", 10),
    months,
    guests: Number(field("guests", 3)),
    name,
    email,
    phone,
    note: field("note", 1000),
    payment: field("payment", 10) === "transfer" ? "transfer" : "cash",
    lang,
    referrerId: referrer?.id ?? null,
    clientId: (await currentClient())?.id ?? null,
    expected: Number(field("total", 12)),
    source: "site",
  });
  if (error) {
    revalidatePath("/", "layout"); // shows the new price, or that the dates are gone
    return error;
  }
  after(() => mailBooking(booking));
  redirect(href(lang, `/reservation/${booking.ref}?cle=${booking.access_key}`));
}

export async function sendMessage(_, data) {
  const field = reader(data);
  const message = { name: field("name", 120), contact: field("contact", 160), body: field("message", 3000) };
  if (!message.name || !message.contact || !message.body) return "missing";
  if (field("website", 10) || tooMany(`message ${await clientIp()}`, 5, 30)) return "busy";
  await run("INSERT INTO messages (name, contact, body, lang, created_at) VALUES (?, ?, ?, ?, ?)", message.name, message.contact, message.body, langFrom(field("lang", 5)), nowIso());
  after(() => mailContact(message));
  return "sent";
}

/* ---------- accounts ---------- */

// Passwords are taken as typed, spaces included
const secretOf = (data, name = "password") => String(data.get(name) ?? "").slice(0, 200);
const emailOf = (data) => reader(data)("email", 160).toLowerCase();
// Three e-mails an hour to one address, whoever asks for them
const mayMail = (email) => mailReady() && !tooMany(`mail ${email}`, 3, 60);

// The role decides where people land, nothing in the form does
function enter({ who }, lang) {
  revalidatePath("/", "layout"); // the menu changes
  redirect(who === "user" ? "/gestion" : href(lang, "/mon-compte"));
}

export async function login(_, data) {
  const email = emailOf(data);
  const lang = langFrom(data.get("lang"));
  const account = await logIn(email, secretOf(data));
  if (account.error === "unverified" && mayMail(email)) {
    const client = await clientByEmail(email);
    const secret = await newLink("email", "client", client.id);
    after(() => mailAccount("email", email, lang, `/confirmer?jeton=${secret}`));
  }
  return account.error ?? enter(account, lang);
}

export async function leave(data) {
  await logOut();
  revalidatePath("/", "layout");
  redirect(href(langFrom(data.get("lang"))));
}

export async function createAccount(_, data) {
  const field = reader(data);
  const [name, email, password, lang] = [field("name", 120), emailOf(data), secretOf(data), langFrom(field("lang", 5))];
  if (!mailReady()) return "closed";
  if (name.length < 2) return "name";
  if (!emailOk(email)) return "email";
  if (password.length < MIN_PASSWORD) return "short";
  if (field("website", 10) || tooMany(`account ${await clientIp()}`, 8, 30) || !mayMail(email)) return "busy";
  const { secret } = await signUp({ name, email, phone: field("phone", 40), password, lang });
  after(() => (secret ? mailAccount("email", email, lang, `/confirmer?jeton=${secret}`) : mailAccount("known", email, lang, "/connexion")));
  return "sent";
}

export async function confirmAccount(_, data) {
  if (tooMany(`confirm ${await clientIp()}`, 10)) return "locked";
  const account = await confirmEmail(secretOf(data, "secret"), secretOf(data));
  if (account.error) return account.error === "password" ? "wrongPassword" : account.error;
  await openSession(account);
  return enter(account, langFrom(data.get("lang")));
}

// Says the same thing whether the account exists or not
export async function askPassword(_, data) {
  const [email, lang] = [emailOf(data), langFrom(data.get("lang"))];
  if (!mailReady()) return "closed";
  if (!emailOk(email)) return "email";
  if (tooMany(`forgot ${await clientIp()}`, 10, 30)) return "busy";
  if (mayMail(email)) {
    after(async () => {
      const secret = await forgotPassword(email);
      if (secret) await mailAccount("password", email, lang, `/mot-de-passe?jeton=${secret}`);
    });
  }
  return "sent";
}

export async function savePassword(_, data) {
  if (tooMany(`choose ${await clientIp()}`, 10)) return "locked";
  const account = await choosePassword(secretOf(data, "secret"), secretOf(data));
  if (account.error) return account.error;
  await openSession(account);
  return enter(account, langFrom(data.get("lang")));
}
