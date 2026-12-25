"use server";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { href, langs } from "@/lib/routes";
import { publicApartment } from "@/lib/server/apartments";
import { clientIp, tooMany } from "@/lib/server/auth";
import { createBooking } from "@/lib/server/bookings";
import { get, nowIso, run } from "@/lib/server/db";
import { mailBooking, mailContact } from "@/lib/server/mail";
import { REFERRAL_COOKIE } from "@/lib/server/referral";

const reader = (data) => (name, max) => String(data.get(name) ?? "").trim().slice(0, max);
const langFrom = (value) => (langs.includes(value) ? value : "fr");

// Both return a key of the dictionary when something is wrong
export async function reserve(_, data) {
  const field = reader(data);
  const [name, email, phone] = [field("name", 120), field("email", 160), field("phone", 40)];
  if (name.length < 2) return "name";
  if (phone.replace(/\D/g, "").length < 8) return "phone";
  if (email && !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]{2,}$/.test(email)) return "email";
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
