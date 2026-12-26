import { randomBytes } from "node:crypto";
import { addDays, addMonths, isDate, nightsBetween, today } from "../dates";
import { commissionOf, quote } from "../pricing";
import { getApartment, syncIcal, takenNights } from "./apartments";
import { log } from "./auth";
import { all, get, isDuplicate, nowIso, tx } from "./db";
import { randomCode } from "./password";

// The rate agreed for this apartment if there is one, else the person's usual rate
async function rateOf(q, userId, apartmentId) {
  return (
    (await q.get("SELECT rate_type, rate_value FROM apartment_rates WHERE user_id = ? AND apartment_id = ?", userId, apartmentId)) ??
    (await q.get("SELECT rate_type, rate_value FROM users WHERE id = ?", userId))
  );
}

const logAttribution = (q, author, bookingId, person, before) =>
  q.run("INSERT INTO affiliation_log (at, author, kind, user_id, booking_id, old_value, new_value) VALUES (?, ?, 'attribution', ?, ?, ?, ?)", nowIso(), author, person?.id ?? null, bookingId, before, person?.name ?? "");

// Returns { booking } or { error }, where error is a key the forms translate.
export async function createBooking({ apartmentId, from, to, months = 0, guests, name, email = "", phone = "", note = "", payment, lang = "fr", referrerId = null, price = null, expected = null, source, user = null, clientId = null }) {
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
      const referrer = referrerId && (await q.get("SELECT id, name FROM users WHERE id = ? AND active = 1 AND role IN ('commercial', 'courtier')", referrerId));
      const rate = referrer ? await rateOf(q, referrer.id, apartment.id) : null;
      const ref = `HR-${randomCode(6, "ABCDEFGHJKMNPQRSTUVWXYZ23456789")}`;
      const { lastInsertRowid: id } = await q.run(
        `INSERT INTO bookings (ref, access_key, apartment_id, source, check_in, check_out, nights, guests, guest_name, guest_email, guest_phone, note, lang, stay_amount, cleaning, total, payment, referrer_id, rate_type, rate_value, commission, created_by, client_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        ref, randomBytes(18).toString("base64url"), apartment.id, source, from, end, nightsBetween(from, end), guests, name, email, phone, note, lang,
        stay, total - stay, total, payment, referrer?.id ?? null, rate?.rate_type ?? null, rate?.rate_value ?? null, rate ? commissionOf(rate, stay) : 0, user?.id ?? null, clientId, nowIso(),
      );
      for (let night = from; night < end; night = addDays(night, 1)) await q.run("INSERT INTO nights (apartment_id, night, booking_id) VALUES (?, ?, ?)", apartment.id, night, id);
      for (const [kind, day] of [["arrival", from], ["departure", end], ["cleaning", end]]) await q.run("INSERT INTO tasks (kind, day, apartment_id, booking_id) VALUES (?, ?, ?, ?)", kind, day, apartment.id, id);
      if (referrer) await logAttribution(q, user?.name ?? "Lien partagé", id, referrer, "");
      await log(user, `Réservation ${ref} créée : ${apartment.name}, du ${from} au ${end}`, q);
      return { booking: await q.get(`${bookingSql} WHERE b.id = ?`, id) };
    });
  } catch (error) {
    if (isDuplicate(error)) return { error: "taken" };
    throw error;
  }
}

const bookingSql = `SELECT b.*, a.name AS apartment, a.slug, a.address, a.city, a.check_in AS arrival_time, a.check_out AS departure_time, u.name AS referrer, m.name AS maker
  FROM bookings b JOIN apartments a ON a.id = b.apartment_id LEFT JOIN users u ON u.id = b.referrer_id LEFT JOIN users m ON m.id = b.created_by`;

export const getBooking = (id) => get(`${bookingSql} WHERE b.id = ?`, Number(id) || 0);
export const getBookingByRef = (ref, key) => get(`${bookingSql} WHERE b.ref = ? AND b.access_key = ?`, ref, key);

// A guest's own bookings: made while logged in, or with the address they confirmed. The next stays first, then the past ones.
export const clientBookings = ({ id, email }) =>
  all(`${bookingSql} WHERE b.client_id = ? OR (b.client_id IS NULL AND lower(b.guest_email) = ?) ORDER BY b.check_in, b.id`, id, email);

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
    const booking = await q.get("SELECT ref, status, commission_paid_at FROM bookings WHERE id = ?", id);
    if (!booking || booking.status === "cancelled") return "Cette réservation est déjà annulée.";
    await q.run("UPDATE bookings SET status = 'cancelled' WHERE id = ?", id);
    await q.run("DELETE FROM nights WHERE booking_id = ?", id);
    await q.run("DELETE FROM tasks WHERE booking_id = ? AND done_at IS NULL", id);
    await log(user, `Réservation ${booking.ref} annulée${booking.commission_paid_at ? ", sa commission était déjà payée" : ""}`, q);
    return null;
  });

export const setPaid = (id, paid, user) =>
  tx(async (q) => {
    const booking = await q.get("UPDATE bookings SET paid = ? WHERE id = ? AND status = 'confirmed' RETURNING ref", paid ? 1 : 0, id);
    if (booking) await log(user, `Réservation ${booking.ref} marquée ${paid ? "réglée" : "à régler"}`, q);
  });

// Credits a booking to somebody else, at that person's current rate. One person at most, and every change is kept.
export const setReferrer = (id, userId, user) =>
  tx(async (q) => {
    const booking = await q.get("SELECT b.ref, b.status, b.apartment_id, b.stay_amount, b.commission_paid_at, b.referrer_id, u.name AS referrer FROM bookings b LEFT JOIN users u ON u.id = b.referrer_id WHERE b.id = ?", id);
    if (!booking) return "Réservation introuvable.";
    if (booking.referrer_id === userId) return null; // the rate of that day stays
    if (booking.status === "cancelled") return "Cette réservation est annulée.";
    if (booking.commission_paid_at) return "La commission est déjà payée, elle ne peut plus changer.";
    const person = userId ? await q.get("SELECT id, name FROM users WHERE id = ? AND active = 1 AND role IN ('commercial', 'courtier')", userId) : null;
    if (userId && !person) return "Cette personne n’est pas active.";
    const rate = person && (await rateOf(q, person.id, booking.apartment_id));
    await q.run(
      "UPDATE bookings SET referrer_id = ?, rate_type = ?, rate_value = ?, commission = ? WHERE id = ?",
      person?.id ?? null, rate?.rate_type ?? null, rate?.rate_value ?? null, rate ? commissionOf(rate, booking.stay_amount) : 0, id,
    );
    await logAttribution(q, user.name, id, person, booking.referrer ?? "");
    await log(user, `Réservation ${booking.ref} attribuée à ${person?.name ?? "personne"}`, q);
    return null;
  });

export const attributionLog = (bookingId) => all("SELECT at, author, old_value, new_value FROM affiliation_log WHERE kind = 'attribution' AND booking_id = ? ORDER BY id DESC", bookingId);

/* ---------- commissions ---------- */

export const commissionTotals = () =>
  all(`SELECT u.id, u.name, u.role, u.active, u.code, u.rate_type, u.rate_value, COUNT(b.id) AS bookings,
      COALESCE(SUM(CASE WHEN b.commission_paid_at IS NULL THEN b.commission END), 0) AS due,
      COALESCE(SUM(CASE WHEN b.commission_paid_at IS NOT NULL THEN b.commission END), 0) AS paid
    FROM users u LEFT JOIN bookings b ON b.referrer_id = u.id AND (b.status = 'confirmed' OR b.commission_paid_at IS NOT NULL)
    WHERE u.role IN ('commercial', 'courtier') AND u.code IS NOT NULL GROUP BY u.id ORDER BY u.active DESC, due DESC, u.name`);

// A cancelled booking earns nothing, unless its commission had already been handed over
export const commissionLines = (userId) =>
  all(`${bookingSql} WHERE b.referrer_id = ? AND (b.status = 'confirmed' OR b.commission_paid_at IS NOT NULL) ORDER BY b.check_in DESC`, userId);

export const payCommissions = (userId, ids, user) =>
  tx(async (q) => {
    let sum = 0;
    for (const id of ids) {
      const row = await q.get("UPDATE bookings SET commission_paid_at = ? WHERE id = ? AND referrer_id = ? AND status = 'confirmed' AND commission_paid_at IS NULL RETURNING commission", nowIso(), id, userId);
      sum += row?.commission ?? 0;
    }
    const person = await q.get("SELECT name FROM users WHERE id = ?", userId);
    if (sum) await log(user, `Commissions payées à ${person.name} : ${sum} DH`, q);
    return sum;
  });

export const rateLabel = (type, value) => (type === "percent" ? `${String(value).replace(".", ",")}\u00a0%` : `${value}\u00a0DH`);
