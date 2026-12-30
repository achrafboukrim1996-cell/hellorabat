import { addMonths, formatDate, isDate, today } from "../dates";
import { centimes, commissionOf, pickRate, rateText } from "../pricing";
import { log } from "./auth";
import { all, get, nowIso, tx } from "./db";

// Everything about commissions is in the tables "commission_rates", "commissions" and "commission_payments".
// The columns of the first version (users.rate_*, apartment_rates, bookings.rate_* and bookings.commission*) were copied there and are no longer read.

/* ---------- rates ---------- */

export const allRates = () => all("SELECT * FROM commission_rates");

// What somebody earns today: their usual rate, and the apartments where another one applies
export async function ratesOf(userId, apartments) {
  const rates = await allRates();
  const usual = pickRate(rates, userId);
  const same = (r) => r.rate_type === usual.rate_type && r.rate_value === usual.rate_value;
  return { usual, special: apartments.map((a) => ({ ...pickRate(rates, userId, a.id), id: a.id, name: a.name })).filter((r) => !same(r)) };
}

// Sets or removes (no rate) one of the four levels. No person: everybody. No apartment: all of them. Only for an administrator, checked by the caller.
export async function setRate(q, admin, userId, apartmentId, rate) {
  const person = userId === null ? null : await q.get("SELECT name FROM users WHERE id = ? AND role IN ('commercial', 'courtier')", userId);
  if (person === undefined) return "Personne introuvable.";
  const apartment = apartmentId === null ? null : await q.get("SELECT name FROM apartments WHERE id = ?", apartmentId);
  if (apartment === undefined) return "Choisissez un appartement.";

  const where = "COALESCE(user_id, 0) = ? AND COALESCE(apartment_id, 0) = ?";
  const old = await q.get(`SELECT rate_type, rate_value FROM commission_rates WHERE ${where}`, userId ?? 0, apartmentId ?? 0);
  const [before, after] = [old, rate].map((r) => (r ? rateText(r.rate_type, r.rate_value) : ""));
  if (before === after) return null;
  await q.run(`DELETE FROM commission_rates WHERE ${where}`, userId ?? 0, apartmentId ?? 0);
  if (rate) await q.run("INSERT INTO commission_rates (user_id, apartment_id, rate_type, rate_value, updated_at) VALUES (?, ?, ?, ?, ?)", userId, apartmentId, rate.rate_type, rate.rate_value, nowIso());
  await q.run("INSERT INTO affiliation_log (at, author, kind, user_id, apartment_id, old_value, new_value) VALUES (?, ?, 'rate', ?, ?, ?, ?)", nowIso(), admin.name, userId, apartmentId, before, after);
  await log(admin, `Commission${person ? ` de ${person.name}` : ""}${apartment ? ` pour ${apartment.name}` : ""}${person || apartment ? "" : " par défaut"} : ${after || "taux retiré"}`, q);
  return null;
}

/* ---------- the life of a commission, always inside the transaction that changes the booking ---------- */

// The booking is counted for somebody: today's rate is written down once and for all
export async function openCommission(q, booking, userId) {
  const rates = await q.all("SELECT * FROM commission_rates WHERE (user_id = ? OR user_id IS NULL) AND (apartment_id = ? OR apartment_id IS NULL)", userId, booking.apartment_id);
  const rate = pickRate(rates, userId, booking.apartment_id);
  const base = booking.stay_amount * 100;
  await q.run(
    "INSERT INTO commissions (booking_id, user_id, rate_type, rate_value, base, amount, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    booking.id, userId, rate.rate_type, rate.rate_value, base, commissionOf(rate, base), nowIso(),
  );
}

const currentLine = (q, bookingId) => q.get("SELECT * FROM commissions WHERE booking_id = ? AND kind = 'booking' AND closed_at IS NULL", bookingId);

// What was already paid is never rewritten. The difference is a line of its own, taken from (or added to) the next payment.
async function adjust(q, line, base, target, note) {
  const { extra } = await q.get("SELECT COALESCE(SUM(amount), 0) AS extra FROM commissions WHERE booking_id = ? AND user_id = ? AND kind = 'adjustment' AND id > ?", line.booking_id, line.user_id, line.id);
  const amount = target - line.amount - extra;
  if (!amount) return;
  await q.run(
    "INSERT INTO commissions (booking_id, user_id, kind, rate_type, rate_value, base, amount, note, created_at) VALUES (?, ?, 'adjustment', ?, ?, ?, ?, ?, ?)",
    line.booking_id, line.user_id, line.rate_type, line.rate_value, base, amount, note, nowIso(),
  );
}

// The stay has another price: the commission follows, with the rate of the first day
export async function updateCommission(q, bookingId, stayAmount) {
  const line = await currentLine(q, bookingId);
  if (!line) return;
  const base = stayAmount * 100;
  const amount = commissionOf(line, base);
  if (line.payment_id) await adjust(q, line, base, amount, "changed");
  else await q.run("UPDATE commissions SET base = ?, amount = ? WHERE id = ?", base, amount, line.id);
}

// The booking is cancelled, or counted for somebody else ("moved"): nothing is earned any more. Tells whether it had been paid.
export async function closeCommission(q, bookingId, note) {
  const line = await currentLine(q, bookingId);
  if (!line) return false;
  await q.run("UPDATE commissions SET closed_at = ?, note = ? WHERE id = ?", nowIso(), line.payment_id ? line.note : note, line.id);
  if (line.payment_id) await adjust(q, line, 0, 0, note);
  return Boolean(line.payment_id);
}

/* ---------- reading ---------- */

// "paid", "cancelled", "due" (earned) once the stay is over, "pending" until then. An adjustment counts at once.
const linesSql = () => `SELECT c.*, u.name AS person, u.role, p.paid_on, p.method, p.reference, b.ref, b.lang, b.access_key, b.guest_name, b.check_in, b.check_out, b.nights, b.stay_amount, b.apartment_id, b.paid AS guest_paid, b.status AS booking_status, b.created_by, b.referrer_id, a.name AS apartment,
    CASE WHEN c.payment_id IS NOT NULL THEN 'paid' WHEN c.closed_at IS NOT NULL THEN 'cancelled' WHEN c.kind = 'adjustment' OR b.check_out <= '${today()}' THEN 'due' ELSE 'pending' END AS state
  FROM commissions c JOIN bookings b ON b.id = c.booking_id JOIN apartments a ON a.id = b.apartment_id JOIN users u ON u.id = c.user_id LEFT JOIN commission_payments p ON p.id = c.payment_id`;

// A booking given to somebody else before any payment was never theirs, so it leaves the list
const theirs = "NOT (c.note = 'moved' AND c.kind = 'booking' AND c.payment_id IS NULL)";
const latest = "ORDER BY b.check_in DESC, b.id DESC, c.id DESC";
export const commissionLines = (userId, q = { all }) => q.all(`${linesSql()} WHERE c.user_id = ? AND ${theirs} ${latest}`, userId);
export const everyLine = () => all(`${linesSql()} WHERE ${theirs} ${latest}`);

export const bookingLines = (bookingId) => all(`${linesSql()} WHERE c.booking_id = ? ORDER BY c.id`, bookingId);

// What counts in the sums: a cancelled commission is worth nothing
export const sumOf = (lines, state) => lines.reduce((n, l) => n + (l.state === state ? l.amount : 0), 0);
export const earned = (line) => (line.state === "cancelled" ? 0 : line.amount);
export const earnedIn = (lines) => lines.reduce((n, l) => n + earned(l), 0);

// The bookings somebody brought that still stand, once each, and what the guests pay for these stays without the cleaning, in centimes
export function broughtIn(lines, userId) {
  const stays = new Map(lines.filter((l) => l.booking_status === "confirmed" && l.referrer_id === userId).map((l) => [l.booking_id, l.stay_amount * 100]));
  return { count: stays.size, turnover: [...stays.values()].reduce((n, amount) => n + amount, 0) };
}

// Twelve months for the chart, by date of departure. It ends with the last month that has a stay, at least this month and at most five months ahead.
export function byMonth(lines, userId) {
  const now = `${today().slice(0, 7)}-01`;
  const last = lines.reduce((max, l) => (l.state !== "cancelled" && l.check_out > max ? l.check_out : max), now);
  const end = last < addMonths(now, 6) ? `${last.slice(0, 7)}-01` : addMonths(now, 5);
  return Array.from({ length: 12 }, (_, i) => {
    const month = addMonths(end, i - 11).slice(0, 7);
    const own = lines.filter((l) => l.check_out.startsWith(month));
    const pending = sumOf(own, "pending");
    return { month, pending, done: earnedIn(own) - pending, ...broughtIn(own, userId) };
  });
}

// What a booking "b" costs in commissions, in centimes, adjustments included
export const feeSql = "(SELECT COALESCE(SUM(amount), 0) FROM commissions WHERE booking_id = b.id AND (payment_id IS NOT NULL OR closed_at IS NULL))";

// Everybody who can bring bookings, and whoever did before changing job or being removed
export const commissionTotals = () =>
  all(`SELECT u.id, u.name, u.role, u.active, u.code, COUNT(DISTINCT CASE WHEN l.booking_status = 'confirmed' AND l.referrer_id = u.id THEN l.booking_id END) AS bookings,
      COALESCE(SUM(CASE WHEN l.state = 'due' THEN l.amount END), 0) AS due,
      COALESCE(SUM(CASE WHEN l.state = 'pending' THEN l.amount END), 0) AS pending,
      COALESCE(SUM(CASE WHEN l.state = 'paid' THEN l.amount END), 0) AS paid
    FROM users u LEFT JOIN (${linesSql()}) l ON l.user_id = u.id
    WHERE u.code IS NOT NULL GROUP BY u.id HAVING u.role = 'commercial' OR u.id IN (SELECT user_id FROM affiliates) OR COUNT(l.id) > 0 ORDER BY u.active DESC, due DESC, pending DESC, u.name`);

// What the stays that ended in a month ("2026-12") earned to everybody, paid or not
export const earnedDuring = async (month) => (await get(`SELECT COALESCE(SUM(amount), 0) AS total FROM (${linesSql()}) WHERE state IN ('due', 'paid') AND check_out LIKE ?`, `${month}%`)).total;

// Who brings the most, by turnover, among everybody's lines. A stay counts in the month it ends, an opening of the link on its day.
export async function ranking(lines, { period = "", role = "" } = {}) {
  const [people, opened] = await Promise.all([
    all("SELECT id, name, role, active, code FROM users WHERE code IS NOT NULL ORDER BY name"),
    all("SELECT user_id, SUM(clicks) AS n FROM affiliate_clicks WHERE day LIKE ? GROUP BY user_id", `${period}%`),
  ]);
  const own = new Map(people.map((p) => [p.id, []]));
  for (const l of lines) if (l.check_out.startsWith(period)) own.get(l.user_id)?.push(l);
  const rows = people
    .filter((p) => (!role || p.role === role) && (own.get(p.id).length > 0 || (p.active && (p.role === "commercial" || p.role === "courtier"))))
    .map((p) => ({ ...p, ...broughtIn(own.get(p.id), p.id), commissions: earnedIn(own.get(p.id)), clicks: opened.find((o) => o.user_id === p.id)?.n ?? 0 }))
    .sort((a, b) => b.turnover - a.turnover || b.count - a.count || b.clicks - a.clicks);
  return rows.map((p) => ({ ...p, rank: p.turnover ? 1 + rows.filter((o) => o.turnover > p.turnover).length : null }));
}

/* ---------- payments ---------- */

export const methods = { transfer: "Virement", cash: "Espèces", cheque: "Chèque", other: "Autre mode" };
// The payments copied from the first version have neither
export const meansOf = ({ method, reference }) => [methods[method], reference && `réf. ${reference}`].filter(Boolean).join(", ");

const inWords = (p) => `${centimes(p.amount)} le ${formatDate(p.paid_on, "fr-FR", { day: "numeric", month: "long", year: "numeric" })}${meansOf(p) && `, ${meansOf(p)}`}`;
const logPayment = (q, admin, userId, before, after) =>
  q.run("INSERT INTO affiliation_log (at, author, kind, user_id, old_value, new_value) VALUES (?, ?, 'payment', ?, ?, ?)", nowIso(), admin.name, userId, before, after);

function wrongPayment({ paidOn, method }) {
  if (!isDate(paidOn) || paidOn < "2020-01-01" || paidOn > today()) return "Vérifiez la date du paiement : elle ne peut pas être dans le futur.";
  return Object.hasOwn(methods, method) ? null : "Choisissez le mode de paiement.";
}

export const getPayment = (id) => get("SELECT * FROM commission_payments WHERE id = ?", id);
export const paymentsTo = (userId) => all("SELECT id, paid_on, method, reference, amount FROM commission_payments WHERE user_id = ? ORDER BY paid_on DESC, id DESC", userId);

// Pays the chosen lines that are due. What is to be taken back is always counted, so nobody can forget it.
// `payment` is { paidOn, method, reference }, with the total the owner had in front of them as `expected`. Gives { id, amount } or { error }.
export const payCommissions = (userId, ids, admin, payment) =>
  tx(async (q) => {
    const error = wrongPayment(payment);
    if (error) return { error };
    const due = (await commissionLines(userId, q)).filter((l) => l.state === "due");
    const chosen = due.filter((l) => l.amount < 0 || (l.amount > 0 && ids.includes(l.id)));
    if (!chosen.some((l) => l.amount > 0)) return { error: "Cochez au moins une commission à payer." };
    const amount = chosen.reduce((n, l) => n + l.amount, 0);
    if (amount < 0) return { error: `Les retenues dépassent de ${centimes(-amount)} les commissions cochées. Cochez-en d’autres, ou attendez les prochaines.` };
    const { paidOn, method, reference = "", expected = amount } = payment;
    if (expected !== amount) return { error: `Le total a changé entre-temps, il est maintenant de ${centimes(amount)}. Vérifiez la liste, puis recommencez.` };
    const { lastInsertRowid: id } = await q.run("INSERT INTO commission_payments (user_id, paid_on, method, reference, amount, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)", userId, paidOn, method, reference, amount, admin.id, nowIso());
    for (const line of chosen) await q.run("UPDATE commissions SET payment_id = ? WHERE id = ?", id, line.id);
    const text = inWords({ amount, paid_on: paidOn, method, reference });
    await logPayment(q, admin, userId, "", text);
    await log(admin, `Commissions payées à ${chosen[0].person} : ${text}`, q);
    return { id, amount };
  });

// A mistake in the date, the means or the reference. The amount and the bookings of a payment never change.
export const correctPayment = (id, payment, admin) =>
  tx(async (q) => {
    const old = await q.get("SELECT p.*, u.name AS person FROM commission_payments p JOIN users u ON u.id = p.user_id WHERE p.id = ?", Number(id) || 0);
    if (!old) return "Paiement introuvable.";
    const error = wrongPayment(payment);
    if (error) return error;
    const { paidOn, method, reference = "" } = payment;
    const [before, after] = [inWords(old), inWords({ amount: old.amount, paid_on: paidOn, method, reference })];
    if (before === after) return null;
    await q.run("UPDATE commission_payments SET paid_on = ?, method = ?, reference = ? WHERE id = ?", paidOn, method, reference, old.id);
    await logPayment(q, admin, old.user_id, before, after);
    await log(admin, `Paiement à ${old.person} corrigé : ${after} (avant : ${before})`, q);
    return null;
  });
