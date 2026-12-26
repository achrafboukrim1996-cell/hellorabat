// The affiliate's dashboard: sums, months of the chart, filters, payments and statements. Always one person's own bookings.
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { flats, nextWeekday, people, useTestDatabase } from "./setup.mjs";

await useTestDatabase();
const { addDays, addMonths, today } = await import("../lib/dates.js");
const { cancelBooking, changeBooking, createBooking, setReferrer } = await import("../lib/server/bookings.js");
const { broughtIn, byMonth, commissionLines, earnedIn, payCommissions, paymentsTo, setRate } = await import("../lib/server/commissions.js");
const { run, tx } = await import("../lib/server/db.js");
const { filterLines, readFilter, statement } = await import("../lib/server/statement.js");

const admin = { id: people.admin, name: "Admin Test", role: "admin" };
const cash = { paidOn: today(), method: "cash", reference: "" };
const omar = { id: people.omar, name: "Omar Courtier", code: "OMAR333" };
const NONE = { period: "", state: "", apartment: 0 };
const month = (n) => addMonths(`${today().slice(0, 7)}-01`, n).slice(0, 7);

let week = 0;
const monday = await nextWeekday(0);
// Two nights at Test Agdal: 1 200 for the stay and 150 for the cleaning, so 120 at 10 %
async function book(referrerId, more = {}) {
  const from = addDays(monday, 14 * week++);
  const { booking, error } = await createBooking({ apartmentId: flats.agdal, from, to: addDays(from, 2), guests: 2, name: "Client Discret", phone: "0612345678", payment: "cash", source: "site", referrerId, ...more });
  assert.equal(error, undefined);
  return booking;
}
// Moves a stay to another month, as if it had been booked for it
const leaveIn = (b, to) => run("UPDATE bookings SET check_in = ?, check_out = ? WHERE id = ?", `${to}-01`, `${to}-03`, b.id);
const payAll = async (userId) => payCommissions(userId, (await commissionLines(userId)).map((l) => l.id), admin, cash);
const files = async (person, query) => (await statement(person, query)).text();

beforeEach(async () => {
  for (const table of ["commissions", "commission_payments", "commission_rates", "affiliation_log", "nights", "bookings"]) await run(`DELETE FROM ${table}`);
  week = 0;
  for (const id of [people.carim, people.omar]) await tx((q) => setRate(q, admin, id, null, { rate_type: "percent", rate_value: 1000 }));
});

test("réservations et chiffre d’affaires : sans le ménage, sans les annulées, chacune une fois", async () => {
  await book(omar.id);
  const paid = await book(omar.id);
  const gone = await book(omar.id);
  const moved = await book(omar.id);
  await book(people.carim);
  await leaveIn(paid, month(-1));
  await leaveIn(gone, month(-1));
  await payAll(omar.id);
  await cancelBooking(gone.id, admin);
  await setReferrer(moved.id, people.carim, admin);
  assert.deepEqual(broughtIn(await commissionLines(omar.id), omar.id), { count: 2, turnover: 240000 });

  // A price changed after the payment adds a line, never a booking. The price typed by the owner includes 150 of cleaning.
  assert.ok((await changeBooking(paid.id, { from: `${month(-1)}-01`, to: `${month(-1)}-03`, price: 2000 }, admin)).ok);
  const lines = await commissionLines(omar.id);
  assert.equal(lines.filter((l) => l.booking_id === paid.id).length, 2);
  assert.deepEqual(broughtIn(lines, omar.id), { count: 2, turnover: 120000 + 185000 });
});

test("graphique : douze mois, au mois du départ, terminé et à venir séparés", async () => {
  await leaveIn(await book(omar.id), month(-1));
  await leaveIn(await book(omar.id), month(-1));
  await leaveIn(await book(omar.id), month(2));
  const months = byMonth(await commissionLines(omar.id), omar.id);
  assert.equal(months.length, 12);
  assert.deepEqual([months[0].month, months.at(-1).month], [month(-9), month(2)], "jusqu’au dernier mois réservé");
  const at = (n) => months.find((m) => m.month === month(n));
  assert.deepEqual(at(-1), { month: month(-1), pending: 0, done: 24000, count: 2, turnover: 240000 });
  assert.deepEqual(at(2), { month: month(2), pending: 12000, done: 0, count: 1, turnover: 120000 });
  assert.deepEqual(at(0), { month: month(0), pending: 0, done: 0, count: 0, turnover: 0 });
});

test("graphique : s’arrête à ce mois sans rien à venir, et cinq mois plus loin au maximum", async () => {
  assert.equal(byMonth([], omar.id).at(-1).month, month(0));
  const far = await book(omar.id);
  await leaveIn(far, month(9));
  assert.equal(byMonth(await commissionLines(omar.id), omar.id).at(-1).month, month(5));
  await leaveIn(far, month(5));
  assert.equal(byMonth(await commissionLines(omar.id), omar.id).at(-1).month, month(5));
  await cancelBooking(far.id, admin);
  assert.equal(byMonth(await commissionLines(omar.id), omar.id).at(-1).month, month(0), "une annulée n’allonge pas le graphique");
});

test("graphique : une commission payée puis annulée retombe à zéro dans son mois", async () => {
  const b = await book(omar.id);
  await leaveIn(b, month(-2));
  await payAll(omar.id);
  await cancelBooking(b.id, admin);
  const { done, count } = byMonth(await commissionLines(omar.id), omar.id).find((m) => m.month === month(-2));
  assert.deepEqual([done, count], [0, 0]);
});

test("filtres : période, état et appartement, seuls ou ensemble", async () => {
  const past = await book(omar.id);
  await leaveIn(past, "2025-03");
  const old = await book(omar.id, { apartmentId: flats.ocean });
  await leaveIn(old, "2025-11");
  const next = await book(omar.id, { apartmentId: flats.ocean });
  const lines = await commissionLines(omar.id);
  const ids = (query) => filterLines(lines, readFilter(query)).map((l) => l.booking_id).sort((a, b) => a - b);
  assert.deepEqual(ids({}), [past.id, old.id, next.id]);
  assert.deepEqual(ids({ periode: "2025" }), [past.id, old.id]);
  assert.deepEqual(ids({ periode: "2025-03" }), [past.id]);
  assert.deepEqual(ids({ etat: "pending" }), [next.id]);
  assert.deepEqual(ids({ etat: "due", appartement: String(flats.ocean) }), [old.id]);
  assert.deepEqual(ids({ periode: "2025", etat: "paid" }), []);
  assert.equal(earnedIn(filterLines(lines, readFilter({ periode: "2025-03" }))), 12000);
});

test("filtres : une adresse bricolée est ignorée", () => {
  assert.deepEqual(readFilter({}), NONE);
  assert.deepEqual(readFilter({ periode: "2025-13", etat: "constructor", appartement: "1 OR 1=1" }), NONE);
  assert.deepEqual(readFilter({ periode: ["2025", "2026"], etat: ["due"], appartement: {} }), NONE);
  assert.deepEqual(readFilter({ periode: "%", etat: "__proto__" }), NONE);
});

test("paiements : les siens seulement, le dernier en premier", async () => {
  await leaveIn(await book(omar.id), month(-3));
  await leaveIn(await book(people.carim), month(-3));
  await payAll(omar.id);
  await payAll(people.carim);
  await run("UPDATE commission_payments SET paid_on = '2025-01-10'");
  await leaveIn(await book(omar.id), month(-2));
  await payAll(omar.id);
  const mine = await paymentsTo(omar.id);
  assert.deepEqual(mine.map((p) => [p.paid_on, p.amount]), [[today(), 12000], ["2025-01-10", 12000]]);
  const lines = await commissionLines(omar.id);
  for (const p of mine) assert.equal(lines.filter((l) => l.payment_id === p.id).reduce((n, l) => n + l.amount, 0), p.amount, "chaque paiement s’explique par ses réservations");
});

test("relevé pour Excel : le même filtre que la liste, jamais les autres, jamais le nom d’un client", async () => {
  const old = await book(omar.id);
  await leaveIn(old, "2025-03");
  const next = await book(omar.id);
  const other = await book(people.carim);
  const everything = await files(omar);
  assert.ok(everything.includes(old.ref) && everything.includes(next.ref) && !everything.includes(other.ref));
  assert.ok(!everything.includes("Client Discret"));
  assert.match(everything, /Omar Courtier;\d{4}-\d\d-\d\d;Toutes les dates\r\n/);
  const march = await files(omar, { periode: "2025-03" });
  assert.ok(march.includes(old.ref) && !march.includes(next.ref));
  assert.match(march, /;Mars 2025\r\n/);
  assert.match(march, /En attente \(DH\);0\r\nÀ payer \(DH\);120\r\nPayé \(DH\);0/);
  // Somebody else's number in the address changes nothing
  assert.ok(!(await files(omar, { id: String(people.carim), user: String(people.carim) })).includes(other.ref));
});

test("relevé PDF : un vrai fichier, avec ou sans réservation, sur plusieurs pages, même avec un nom arabe", async () => {
  const pdf = async (person, query = {}) => {
    const response = await statement(person, { ...query, format: "pdf" });
    const file = Buffer.from(await response.arrayBuffer());
    assert.equal(file.toString("latin1", 0, 5), "%PDF-");
    assert.match(file.toString("latin1", file.length - 10), /%%EOF/);
    return { name: response.headers.get("content-disposition"), type: response.headers.get("content-type"), cache: response.headers.get("cache-control"), pages: Number(file.toString("latin1").match(/\/Count (\d+)/)[1]) };
  };
  assert.deepEqual(await pdf(omar), { name: `attachment; filename="commissions-omar-courtier-${today()}.pdf"`, type: "application/pdf", cache: "no-store", pages: 1 });
  const { id } = await book(omar.id);
  for (let i = 0; i < 60; i++) await run("INSERT INTO commissions (booking_id, user_id, kind, rate_type, rate_value, base, amount, note, created_at) VALUES (?, ?, 'adjustment', 'percent', 1000, 0, -1, 'changed', '2026-01-01')", id, omar.id);
  assert.ok((await pdf(omar)).pages > 1);
  assert.equal((await pdf(omar, { periode: "2020" })).name, 'attachment; filename="commissions-omar-courtier-2020.pdf"');
  await run("UPDATE apartments SET name = 'شقة 12 الرباط' WHERE id = ?", flats.agdal);
  assert.match((await pdf({ ...omar, name: "محمد العلوي" })).name, /commissions-omar333-/);
  await run("UPDATE apartments SET name = 'Test Agdal' WHERE id = ?", flats.agdal);
});
