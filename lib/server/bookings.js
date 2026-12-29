import { randomBytes } from "node:crypto";
import { addDays, addMonths, isDate, nightsBetween, today } from "../dates";
import { money, quote, stayFor } from "../pricing";
import { getApartment, syncIcal, takenByOthers, takenNights } from "./apartments";
import { log } from "./auth";
import { closeCommission, feeSql, openCommission, updateCommission } from "./commissions";
import { all, get, isDuplicate, nowIso, tx } from "./db";
import { randomCode } from "./password";
import { phoneKey } from "./settings";

const logAttribution = (q, author, bookingId, person, before) =>
  q.run("INSERT INTO affiliation_log (at, author, kind, user_id, booking_id, old_value, new_value) VALUES (?, ?, 'attribution', ?, ?, ?, ?)", nowIso(), author, person?.id ?? null, bookingId, before, person?.name ?? "");

// Letters only, so that "Inès  EL FASSI" is "ines el fassi"
const plainName = (name) => name.normalize("NFD").replace(/\p{M}/gu, "").replace(/[^\p{L}]+/gu, " ").trim().toLowerCase();

// An affiliate earns nothing on their own stays: same phone or address as the guest or as the account the guest is logged in to,
// or their own name typed in the form they use for their guests. Commercials book for the agency, so this is not about them.
async function isOwnStay(q, person, { name, email, phone, clientId = null, madeBy = null }) {
  if (person.role !== "courtier") return false;
  const account = clientId && (await q.get("SELECT email, phone FROM clients WHERE id = ?", clientId));
  const [mail, number] = [person.email?.toLowerCase(), phoneKey(person.phone)];
  return [{ email, phone }, account].some((guest) => guest && ((mail && guest.email.trim().toLowerCase() === mail) || (number && phoneKey(guest.phone) === number))) || (madeBy === person.id && plainName(name) === plainName(person.name));
}

// Whoever may bring bookings today
const bringer = (q, id) => q.get("SELECT id, name, email, phone, role FROM users WHERE id = ? AND active = 1 AND role IN ('commercial', 'courtier')", id);

// One row per night: the primary key refuses a night that somebody else already has
async function holdNights(q, apartmentId, bookingId, from, to) {
  for (let night = from; night < to; night = addDays(night, 1)) await q.run("INSERT INTO nights (apartment_id, night, booking_id) VALUES (?, ?, ?)", apartmentId, night, bookingId);
}

// Returns { booking } or { error }, where error is a key the forms translate.
// It is counted for `referrerId`, or for `linkId` (whose link was opened) when the first one is booking for themself.
export async function createBooking({ apartmentId, from, to, months = 0, guests, name, email = "", phone = "", note = "", payment, lang = "fr", referrerId = null, linkId = null, price = null, expected = null, source, user = null, clientId = null }) {
  const apartment = await getApartment(apartmentId);
  if (!apartment || (source === "site" && apartment.status !== "online")) return { error: "gone" };
  if (!isDate(from) || from < today()) return { error: "dates" };
  const end = months ? addMonths(from, months) : to;
  if (!isDate(end) || end <= from || nightsBetween(from, end) > 400) return { error: "dates" };
  if (!(guests >= 1 && guests <= apartment.capacity)) return { error: "guests" };
  if (source === "site" && nightsBetween(from, end) < apartment.min_nights) return { error: "minimum" };

  const list = quote(apartment, from, end, months);
  if (!list && price === null) return { error: "price" };
  if (expected !== null && expected !== list.total) return { error: "changed" };
  // An agreed total typed by the agency covers the cleaning fee too
  const cleaning = apartment.cleaning;
  const total = price ?? list.total;
  const stay = Math.max(0, total - cleaning);

  await syncIcal(apartment, 1);
  try {
    return await tx(async (q) => {
      if ((await takenNights(apartment.id, from, end, q)).length) return { error: "taken" };
      let [referrer, own] = [null, null];
      for (const candidate of [referrerId, linkId]) {
        const person = !referrer && candidate && (await bringer(q, candidate));
        if (!person) continue;
        if (await isOwnStay(q, person, { name, email, phone, clientId, madeBy: user?.id })) own = person;
        else referrer = person;
      }
      const ref = `HR-${randomCode(6, "ABCDEFGHJKMNPQRSTUVWXYZ23456789")}`;
      const { lastInsertRowid: id } = await q.run(
        `INSERT INTO bookings (ref, access_key, apartment_id, source, check_in, check_out, nights, guests, guest_name, guest_email, guest_phone, note, lang, stay_amount, cleaning, total, payment, referrer_id, created_by, client_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ref, randomBytes(18).toString("base64url"), apartment.id, source, from, end, nightsBetween(from, end), guests, name, email, phone, note, lang,
        stay, total - stay, total, payment, referrer?.id ?? null, user?.id ?? null, clientId, nowIso(),
      );
      await holdNights(q, apartment.id, id, from, end);
      for (const [kind, day] of [["arrival", from], ["departure", end], ["cleaning", end]]) await q.run("INSERT INTO tasks (kind, day, apartment_id, booking_id) VALUES (?, ?, ?, ?)", kind, day, apartment.id, id);
      if (referrer) {
        await openCommission(q, { id, apartment_id: apartment.id, stay_amount: stay }, referrer.id);
        await logAttribution(q, user?.name ?? "Lien partagé", id, referrer, "");
      }
      await log(user, `Réservation ${ref} créée : ${apartment.name}, du ${from} au ${end}${own ? `. Sans commission pour ${own.name}, qui réserve pour soi` : ""}`, q);
      return { booking: await q.get(`${bookingSql} WHERE b.id = ?`, id) };
    });
  } catch (error) {
    if (isDuplicate(error)) return { error: "taken" };
    throw error;
  }
}

// "fee" is what the booking costs in commissions, in centimes, and the other fee_* come from the line that counts today
const bookingSql = `SELECT b.*, a.name AS apartment, a.slug, a.address, a.city, a.lat, a.lng, a.check_in AS arrival_time, a.check_out AS departure_time, u.name AS referrer, m.name AS maker,
    ${feeSql} AS fee, c.rate_type AS fee_type, c.rate_value AS fee_value, p.paid_on AS fee_paid_on
  FROM bookings b JOIN apartments a ON a.id = b.apartment_id LEFT JOIN users u ON u.id = b.referrer_id LEFT JOIN users m ON m.id = b.created_by
    LEFT JOIN commissions c ON c.booking_id = b.id AND c.kind = 'booking' AND c.closed_at IS NULL LEFT JOIN commission_payments p ON p.id = c.payment_id`;

export const getBooking = (id) => get(`${bookingSql} WHERE b.id = ?`, Number(id) || 0);
export const getBookingByRef = (ref, key) => get(`${bookingSql} WHERE b.ref = ? AND b.access_key = ?`, ref, key);

// A guest's own bookings: made while logged in, or with the address they confirmed. The next stays first, then the past ones.
export const clientBookings = ({ id, email }) =>
  all(`${bookingSql} WHERE b.client_id = ? OR (b.client_id IS NULL AND lower(b.guest_email) = ?) ORDER BY b.check_in, b.id`, id, email);

// The stays that may have an e-mail to receive today: from two days before the arrival to a week after the departure
export const staysAround = (now) =>
  all(`${bookingSql} WHERE b.status = 'confirmed' AND b.guest_email <> '' AND b.check_in <= ? AND b.check_out >= ? ORDER BY b.check_in, b.id`, addDays(now, 2), addDays(now, -7));

// Commercials only ever see the bookings they brought
export function listBookings({ user, status = "", month = "", apartment = 0 } = {}) {
  const where = ["1 = 1"];
  const params = [];
  const add = (sql, ...values) => { where.push(sql); params.push(...values); };
  if (user && user.role !== "admin") add("b.referrer_id = ?", user.id);
  if (status) add("b.status = ?", status);
  if (/^\d{4}-\d{2}$/.test(month)) add("b.check_in LIKE ?", `${month}-%`);
  if (apartment) add("b.apartment_id = ?", apartment);
  return all(`${bookingSql} WHERE ${where.join(" AND ")} ORDER BY b.check_in DESC, b.id DESC`, ...params);
}

export const cancelBooking = (id, user) =>
  tx(async (q) => {
    const booking = await q.get("SELECT ref, status FROM bookings WHERE id = ?", id);
    if (!booking || booking.status === "cancelled") return "Cette réservation est déjà annulée.";
    await q.run("UPDATE bookings SET status = 'cancelled' WHERE id = ?", id);
    await q.run("DELETE FROM nights WHERE booking_id = ?", id);
    await q.run("DELETE FROM tasks WHERE booking_id = ? AND done_at IS NULL", id);
    const paid = await closeCommission(q, id, "cancelled");
    await log(user, `Réservation ${booking.ref} annulée${paid ? ", sa commission déjà payée sera déduite" : ""}`, q);
    return null;
  });

// Other dates or another agreed price, cleaning included. No price: the one of the site for these dates. The cleaning fee of the booking stays.
// Gives { ok } or { error }, with a sentence to show.
export async function changeBooking(id, { from, to, price = null }, user) {
  const before = await getBooking(id);
  if (before?.status !== "confirmed") return { error: "Cette réservation est annulée." };
  const first = before.check_in < today() ? before.check_in : today();
  if (!isDate(from) || !isDate(to) || from < first || to <= from || nightsBetween(from, to) > 400) return { error: "Vérifiez les dates." };
  const apartment = await getApartment(before.apartment_id);
  const stay = price === null ? stayFor(apartment, before, from, to) : Math.max(0, price - before.cleaning);
  if (stay === null) return { error: "Cet appartement n’a pas de prix pour ces dates. Indiquez le prix total." };
  const total = price ?? stay + before.cleaning;
  if (from === before.check_in && to === before.check_out && total === before.total) return { ok: "Rien n’a changé." };

  await syncIcal(apartment, 1);
  const taken = { error: "Une partie de ces nuits est déjà prise." };
  try {
    return await tx(async (q) => {
      if ((await takenByOthers(before, from, to, q)).length) return taken;
      const { changes } = await q.run("UPDATE bookings SET check_in = ?, check_out = ?, nights = ?, stay_amount = ?, cleaning = ?, total = ? WHERE id = ? AND status = 'confirmed'", from, to, nightsBetween(from, to), stay, total - stay, total, before.id);
      if (!changes) return { error: "Cette réservation est annulée." };
      await q.run("DELETE FROM nights WHERE booking_id = ?", before.id);
      await holdNights(q, apartment.id, before.id, from, to);
      await q.run("UPDATE tasks SET day = CASE WHEN kind = 'arrival' THEN ? ELSE ? END WHERE booking_id = ? AND kind IN ('arrival', 'departure', 'cleaning') AND done_at IS NULL", from, to, before.id);
      await updateCommission(q, before.id, stay);
      await log(user, `Réservation ${before.ref} modifiée : du ${from} au ${to}, ${money(total)} (avant : du ${before.check_in} au ${before.check_out}, ${money(before.total)})`, q);
      const gap = total - before.total;
      return { ok: `Réservation modifiée.${before.paid && gap ? ` Le client avait réglé ${money(before.total)} : il reste ${money(Math.abs(gap))} à ${gap > 0 ? "encaisser" : "lui rendre"}.` : ""}` };
    });
  } catch (error) {
    if (isDuplicate(error)) return taken;
    throw error;
  }
}

// Tells whether it changed
export const setPaid = (id, paid, user) =>
  tx(async (q) => {
    const booking = await q.get("UPDATE bookings SET paid = ?1 WHERE id = ?2 AND paid <> ?1 AND status = 'confirmed' RETURNING ref", paid ? 1 : 0, id);
    if (booking) await log(user, `Réservation ${booking.ref} marquée ${paid ? "réglée" : "à régler"}`, q);
    return Boolean(booking);
  });

// Credits a booking to somebody else, at that person's current rate. One person at most, and every change is kept.
export const setReferrer = (id, userId, user) =>
  tx(async (q) => {
    const booking = await q.get("SELECT b.ref, b.status, b.id, b.apartment_id, b.stay_amount, b.referrer_id, b.guest_name, b.guest_email, b.guest_phone, b.client_id, b.created_by, u.name AS referrer FROM bookings b LEFT JOIN users u ON u.id = b.referrer_id WHERE b.id = ?", id);
    if (!booking) return "Réservation introuvable.";
    if (booking.referrer_id === userId) return null; // the rate of that day stays
    if (booking.status === "cancelled") return "Cette réservation est annulée.";
    const person = userId ? await bringer(q, userId) : null;
    if (userId && !person) return "Cette personne n’est pas active.";
    if (person && (await isOwnStay(q, person, { name: booking.guest_name, email: booking.guest_email, phone: booking.guest_phone, clientId: booking.client_id, madeBy: booking.created_by }))) return `${person.name} a réservé pour soi : pas de commission sur ses propres séjours.`;
    // What the first person was already paid is taken back from their next payment
    await closeCommission(q, id, "moved");
    await q.run("UPDATE bookings SET referrer_id = ? WHERE id = ?", person?.id ?? null, id);
    if (person) await openCommission(q, booking, person.id);
    await logAttribution(q, user.name, id, person, booking.referrer ?? "");
    await log(user, `Réservation ${booking.ref} attribuée à ${person?.name ?? "personne"}`, q);
    return null;
  });

export const attributionLog = (bookingId) => all("SELECT at, author, old_value, new_value FROM affiliation_log WHERE kind = 'attribution' AND booking_id = ? ORDER BY id DESC", bookingId);
