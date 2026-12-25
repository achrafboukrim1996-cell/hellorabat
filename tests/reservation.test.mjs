// The booking as it worked before the affiliation. These tests must keep passing, unchanged, at every step.
import assert from "node:assert/strict";
import { test } from "node:test";
import { flats, nextWeekday, people, useTestDatabase } from "./setup.mjs";

await useTestDatabase();
const { addDays, addMonths, today } = await import("../lib/dates.js");
const { quote } = await import("../lib/pricing.js");
const { cancelBooking, createBooking, getBooking } = await import("../lib/server/bookings.js");
const { getApartment } = await import("../lib/server/apartments.js");
const { all, get, run } = await import("../lib/server/db.js");

const monday = await nextWeekday(0);
const guest = { guests: 2, name: "Client Test", phone: "0612345678", payment: "cash", source: "site" };
const book = (more) => createBooking({ ...guest, apartmentId: flats.agdal, ...more });
const admin = { id: people.admin, name: "Admin Test", role: "admin" };

test("prix : semaine, week-end, période et mois", async () => {
  const a = await getApartment(flats.agdal);
  assert.equal(quote(a, monday, addDays(monday, 2)).total, 2 * 600 + 150);
  assert.equal(quote(a, addDays(monday, 4), addDays(monday, 7)).total, 2 * 750 + 600 + 150, "vendredi et samedi au prix du week-end");
  assert.equal(quote(a, monday, addMonths(monday, 2), 2).total, 2 * 12000 + 150);
  await run("INSERT INTO seasons (apartment_id, name, first_day, last_day, price) VALUES (?, 'Été', ?, ?, 1000)", flats.ocean, monday, addDays(monday, 1));
  assert.equal(quote(await getApartment(flats.ocean), monday, addDays(monday, 3)).total, 1000 + 1000 + 900 + 200);
  assert.equal(quote(await getApartment(flats.sansPrix), monday, addDays(monday, 2)), null);
});

test("réservation sans affilié : montants, nuits bloquées, tâches, aucune commission", async () => {
  const { booking: b, error } = await book({ from: monday, to: addDays(monday, 3), expected: 1950 });
  assert.equal(error, undefined);
  assert.deepEqual([b.status, b.stay_amount, b.cleaning, b.total, b.nights], ["confirmed", 1800, 150, 1950, 3]);
  assert.deepEqual([b.referrer_id, b.rate_type, b.rate_value, b.commission], [null, null, null, 0]);
  assert.match(b.ref, /^HR-[A-Z2-9]{6}$/);
  assert.equal((await all("SELECT night FROM nights WHERE booking_id = ?", b.id)).length, 3);
  assert.deepEqual((await all("SELECT kind FROM tasks WHERE booking_id = ? ORDER BY id", b.id)).map((t) => t.kind), ["arrival", "departure", "cleaning"]);
});

test("double réservation refusée, séjour qui suit accepté", async () => {
  assert.equal((await book({ from: addDays(monday, 2), to: addDays(monday, 4) })).error, "taken");
  assert.ok((await book({ from: addDays(monday, 3), to: addDays(monday, 5) })).booking);
});

test("huit demandes en même temps : une seule passe", async () => {
  const from = addDays(monday, 14);
  const answers = await Promise.all(Array.from({ length: 8 }, () => book({ from, to: addDays(from, 2) })));
  assert.equal(answers.filter((a) => a.booking).length, 1);
  assert.equal(answers.filter((a) => a.error === "taken").length, 7);
});

test("contrôles : dates, voyageurs, séjour minimum, prix changé, sans prix", async () => {
  const from = addDays(monday, 21);
  assert.equal((await book({ from: addDays(today(), -1), to: from })).error, "dates");
  assert.equal((await book({ from, to: from })).error, "dates");
  assert.equal((await book({ from, to: addDays(from, 2), guests: 5 })).error, "guests");
  assert.equal((await book({ from, to: addDays(from, 1) })).error, "minimum");
  assert.equal((await book({ from, to: addDays(from, 2), expected: 1 })).error, "changed");
  assert.equal((await book({ apartmentId: flats.sansPrix, from, to: addDays(from, 2) })).error, "price");
  await run("UPDATE apartments SET status = 'draft' WHERE id = ?", flats.sale);
  assert.equal((await book({ apartmentId: flats.sale, from, to: addDays(from, 4) })).error, "gone");
});

test("nuits prises sur Airbnb refusées", async () => {
  const from = addDays(monday, 28);
  await run("INSERT INTO ical_nights VALUES (?, ?)", flats.agdal, addDays(from, 1));
  assert.equal((await book({ from, to: addDays(from, 2) })).error, "taken");
});

test("prix convenu par l’agence, ménage compris", async () => {
  const from = addDays(monday, 35);
  const { booking: b } = await book({ from, to: addDays(from, 2), price: 1000, source: "agence", user: admin });
  assert.deepEqual([b.stay_amount, b.cleaning, b.total], [850, 150, 1000]);
});

test("réservation avec apporteur : la personne et sa commission sont inscrites", async () => {
  const from = addDays(monday, 42);
  const { booking: b } = await book({ from, to: addDays(from, 2), referrerId: people.carim });
  assert.deepEqual([b.referrer_id, b.commission], [people.carim, 120], "10 % de 1 200, sans le ménage");
  await run("UPDATE users SET rate_value = 50 WHERE id = ?", people.carim);
  assert.equal((await getBooking(b.id)).commission, 120, "un nouveau taux ne change pas une réservation déjà faite");
  await run("UPDATE users SET rate_value = 10 WHERE id = ?", people.carim);
});

test("annulation : les nuits se libèrent, une seule fois", async () => {
  const from = addDays(monday, 49);
  const { booking: b } = await book({ from, to: addDays(from, 2) });
  assert.equal(await cancelBooking(b.id, admin), null);
  assert.equal((await get("SELECT status FROM bookings WHERE id = ?", b.id)).status, "cancelled");
  assert.equal((await all("SELECT night FROM nights WHERE booking_id = ?", b.id)).length, 0);
  assert.ok(await cancelBooking(b.id, admin), "la deuxième annulation est refusée");
  assert.ok((await book({ from, to: addDays(from, 2) })).booking, "les dates se réservent de nouveau");
});
