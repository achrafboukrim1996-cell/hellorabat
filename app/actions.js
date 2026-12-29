"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { href, langs } from "@/lib/routes";
import { publicApartment } from "@/lib/server/apartments";
import { choosePassword, confirmEmail, emailOk, forgotPassword, MIN_PASSWORD, newLink, signUp } from "@/lib/server/accounts";
import { joinAffiliates, readBank, saveOwnDetails } from "@/lib/server/affiliates";
import { clientIp, currentAffiliate, currentClient, logIn, logOut, openSession, requireAffiliate, tooMany } from "@/lib/server/auth";
import { createBooking } from "@/lib/server/bookings";
import { get, nowIso, run } from "@/lib/server/db";
import { mailAccount, mailBooking, mailContact, mailJoined, mailReady } from "@/lib/server/mail";
import { checkPassword, hashPassword } from "@/lib/server/password";
import { referrerOfVisitor } from "@/lib/server/referral";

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

  // An affiliate who is logged in books for a guest: it is theirs, whatever link was opened on this browser before
  const affiliate = await currentAffiliate();
  const agent = affiliate?.status === "active" ? affiliate : null;
  if (field("agent", 1) && !agent) return "login"; // logged out since the page was opened: better to say so than to lose their commission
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
    referrerId: agent?.id ?? (await referrerOfVisitor()),
    clientId: (await currentClient())?.id ?? null,
    expected: Number(field("total", 12)),
    source: "site",
    user: agent,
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
  const { lastInsertRowid } = await run("INSERT INTO messages (name, contact, body, lang, created_at) VALUES (?, ?, ?, ?, ?)", message.name, message.contact, message.body, langFrom(field("lang", 5)), nowIso());
  after(() => mailContact(lastInsertRowid, message));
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
  redirect(who === "user" ? "/gestion" : href(lang, who === "affiliate" ? "/affilie" : "/mon-compte"));
}

export async function login(_, data) {
  const email = emailOf(data);
  const lang = langFrom(data.get("lang"));
  const account = await logIn(email, secretOf(data));
  if (account.error === "unverified" && mayMail(email)) {
    const secret = await newLink("email", account.who, account.id);
    after(() => mailAccount(account.who === "affiliate" ? "affiliate" : "email", email, lang, `/confirmer?jeton=${secret}`));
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
  if (account.waiting) after(() => mailJoined(account.id));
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

/* ---------- affiliates ---------- */

// Phone, town and bank details are asked in two forms. Gives { error }, a key of the dictionary, or the values.
function readDetails(data) {
  const field = reader(data);
  const [phone, city, bank] = [field("phone", 40), field("city", 60), readBank(field("bank", 60))];
  if (phone.replace(/\D/g, "").length < 8) return { error: "phone" };
  if (city.length < 2) return { error: "city" };
  if (bank === null) return { error: "bank" };
  return { phone, city, bank };
}

// Only ever makes a request: the owner accepts it, and no field can say otherwise
export async function askAffiliation(_, data) {
  const field = reader(data);
  const [name, email, password, lang] = [field("name", 80), emailOf(data), secretOf(data), langFrom(field("lang", 5))];
  if (!mailReady()) return "closed";
  if (name.length < 2) return "name";
  const details = readDetails(data);
  if (details.error === "phone") return "phone";
  if (!emailOk(email)) return "email";
  if (details.error) return details.error;
  if (password.length < MIN_PASSWORD) return "short";
  if (field("website", 10) || tooMany(`account ${await clientIp()}`, 8, 30) || !mayMail(email)) return "busy";
  const { secret } = await joinAffiliates({ name, email, password, lang, ...details });
  after(() => (secret ? mailAccount("affiliate", email, lang, `/confirmer?jeton=${secret}`) : mailAccount("known", email, lang, "/connexion")));
  return "sent";
}

export async function saveAffiliateDetails(_, data) {
  const me = await requireAffiliate(langFrom(data.get("lang")));
  const details = readDetails(data);
  if (details.error) return details.error;
  await saveOwnDetails(me, details);
  revalidatePath("/", "layout");
  return "saved";
}

export async function saveAffiliatePassword(_, data) {
  const me = await requireAffiliate(langFrom(data.get("lang")));
  if (tooMany(`password ${me.id}`, 10)) return "locked";
  const { password } = await get("SELECT password FROM users WHERE id = ?", me.id);
  if (!(await checkPassword(secretOf(data, "current"), password))) return "current";
  if (secretOf(data).length < MIN_PASSWORD) return "short";
  await run("UPDATE users SET password = ? WHERE id = ?", await hashPassword(secretOf(data)), me.id);
  return "saved";
}
