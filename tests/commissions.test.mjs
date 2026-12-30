// Rates and commissions: which rate applies, what is written down, and what happens when a booking changes, before and after the payment.
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { cookieJar, flats, nextWeekday, PASSWORD, people, useTestDatabase } from "./setup.mjs";

await useTestDatabase();
const actions = await import("../app/gestion/actions.js");
const { addDays, addMonths, today } = await import("../lib/dates.js");
const { centimes, commissionOf, decimal, pickRate, rateText } = await import("../lib/pricing.js");
const { joinAffiliates } = await import("../lib/server/affiliates.js");
const { logIn, logOut, teamDoor } = await import("../lib/server/auth.js");
const { attributionLog, cancelBooking, changeBooking, createBooking, getBooking, setReferrer } = await import("../lib/server/bookings.js");
const { allRates, bookingLines, commissionLines, commissionTotals, earnedDuring, payCommissions, ratesOf, setRate } = await import("../lib/server/commissions.js");
const { all, get, run, tx } = await import("../lib/server/db.js");
const { statement } = await import("../lib/server/statement.js");

const admin = { id: people.admin, name: "Admin Test", role: "admin" };
const cash = { paidOn: today(), method: "cash", reference: "" };
const percent = (n) => ({ rate_type: "percent", rate_value: n });
const fixed = (n) => ({ rate_type: "fixed", rate_value: n });
const rate = (userId, apartmentId, value) => tx((q) => setRate(q, admin, userId, apartmentId, value));

let week = 0;
const monday = await nextWeekday(0);
// Two nights at Test Agdal: 1 200 for the stay and 150 for the cleaning
async function book(referrerId, more = {}) {
  const from = addDays(monday, 14 * week++);
  const { booking, error } = await createBooking({ apartmentId: flats.agdal, from, to: addDays(from, 2), guests: 2, name: "Client", phone: "0612345678", payment: "cash", source: "agence", user: admin, referrerId, ...more });
  assert.equal(error, undefined);
  return booking;
}
// As if the stay had ended yesterday
async function finish(b) {
  await run("UPDATE bookings SET check_in = ?, check_out = ? WHERE id = ?", addDays(today(), -3), addDays(today(), -1), b.id);
  return b;
}
const summary = async (id) => (await bookingLines(id)).map((l) => [l.user_id, l.kind, l.amount, l.state]);
const payAll = async (userId) => payCommissions(userId, (await commissionLines(userId)).map((l) => l.id), admin, cash);
const totals = async (userId) => {
  const { due, pending, paid } = (await commissionTotals()).find((p) => p.id === userId);
  return { due, pending, paid };
};

// Every test starts without any commission, with the rates the site had before: Carim 10 %, Omar 200 DH
beforeEach(async () => {
  for (const table of ["commissions", "commission_payments", "commission_rates", "affiliation_log", "nights", "bookings"]) await run(`DELETE FROM ${table}`);
  await rate(people.carim, null, percent(1000));
  await rate(people.omar, null, fixed(20000));
  await run("DELETE FROM affiliation_log");
  await logOut();
  globalThis.hellorabatTries?.clear();
});

/* ---------- calculation ---------- */

test("calcul en nombres entiers : jamais d’erreur de virgule", () => {
  assert.equal(commissionOf(percent(1000), 120000), 12000);
  assert.equal(commissionOf(percent(1250), 135000), 16875, "12,5 % de 1 350 DH : 168,75 DH");
  assert.equal(commissionOf(percent(1), 5000), 1, "un demi-centime est arrondi au-dessus");
  assert.equal(commissionOf(percent(1), 4999), 0);
  assert.equal(commissionOf(percent(715), 10000), 715, "7,15 % de 100 DH, faux avec des nombres à virgule");
  assert.equal(commissionOf(percent(3333), 100000000), 33330000, "un million de dirhams");
  assert.equal(commissionOf(percent(10000), 123400), 123400);
  assert.equal(commissionOf(percent(0), 123400), 0);
  assert.equal(commissionOf(fixed(20050), 5), 20050, "un montant fixe est par réservation");
  // Against exact arithmetic, on many amounts
  for (let base = 100; base < 400000; base += 7300) for (let r = 0; r <= 10000; r += 37) assert.equal(commissionOf(percent(r), base), Number((BigInt(base) * BigInt(r) * 2n + 10000n) / 20000n));
});

test("écriture des montants et des taux", () => {
  const plain = (text) => text.replace(/[\u00a0\u202f]/g, " ");
  assert.deepEqual([16875, 12000, 5, -12050, 0].map(decimal), ["168,75", "120", "0,05", "-120,50", "0"]);
  assert.deepEqual([16875, 12000, 123456700].map((n) => plain(centimes(n))), ["168,75 DH", "120 DH", "1 234 567 DH"]);
  assert.equal(centimes(-20000, "ar-MA-u-nu-latn"), "\u2066-200\u2069\u00a0درهم", "le moins reste devant son nombre");
  assert.equal(plain(rateText("percent", 1250)), "12,5 %");
  assert.equal(plain(rateText("percent", 1000, "en-GB")), "10%");
  assert.equal(plain(rateText("fixed", 20000)), "200 DH");
});

/* ---------- which rate applies ---------- */

test("priorité : personne et appartement, puis personne, puis appartement, puis défaut", async () => {
  const applied = async (referrerId, apartmentId = flats.agdal) => {
    const b = await book(referrerId, { apartmentId });
    return [b.fee_type, b.fee_value];
  };
  await rate(people.carim, null, null);
  assert.deepEqual(await applied(people.carim), ["percent", 0], "rien de réglé : 0 %");
  await rate(null, null, percent(500));
  assert.deepEqual(await applied(people.carim), ["percent", 500], "le taux par défaut");
  await rate(null, flats.agdal, percent(700));
  assert.deepEqual(await applied(people.carim), ["percent", 700], "l’appartement avant le défaut");
  assert.deepEqual(await applied(people.carim, flats.ocean), ["percent", 500], "mais pas pour un autre appartement");
  await rate(people.carim, null, percent(900));
  assert.deepEqual(await applied(people.carim), ["percent", 900], "la personne avant l’appartement");
  await rate(people.carim, flats.agdal, fixed(30000));
  assert.deepEqual(await applied(people.carim), ["fixed", 30000], "la personne dans cet appartement avant tout");
  assert.deepEqual(await applied(people.carim, flats.ocean), ["percent", 900]);
  assert.deepEqual(await applied(people.omar), ["fixed", 20000], "le taux d’un autre ne change rien");
  await rate(people.carim, flats.agdal, percent(0));
  assert.deepEqual(await applied(people.carim), ["percent", 0], "0 % choisi exprès est un vrai taux");
  await rate(people.carim, flats.agdal, null);
  assert.deepEqual(await applied(people.carim), ["percent", 900], "retiré : le suivant s’applique");
});

test("le résultat ne dépend pas de l’ordre des taux dans la base", () => {
  const rates = [
    { user_id: null, apartment_id: null, ...percent(1) }, { user_id: null, apartment_id: 1, ...percent(2) },
    { user_id: 2, apartment_id: null, ...percent(3) }, { user_id: 2, apartment_id: 1, ...percent(4) }, { user_id: 3, apartment_id: 1, ...percent(5) },
  ];
  for (const list of [rates, [...rates].reverse()]) {
    assert.deepEqual([[2, 1], [2, 9], [9, 1], [9, 9], [3, 1], [3, 9]].map(([u, a]) => pickRate(list, u, a).rate_value), [4, 3, 2, 1, 5, 1]);
    assert.equal(pickRate(list, 2).rate_value, 3);
  }
});

test("la personne voit son taux et les appartements où il est différent, sans les taux des autres", async () => {
  await rate(null, null, percent(500));
  await rate(null, flats.agdal, percent(700));
  await rate(people.carim, flats.ocean, percent(4000));
  const flatsList = Object.entries(flats).map(([name, id]) => ({ id, name }));
  const omar = await ratesOf(people.omar, flatsList);
  assert.deepEqual([omar.usual.rate_value, omar.special], [20000, []]);
  await rate(people.omar, null, null);
  const after = await ratesOf(people.omar, flatsList);
  assert.deepEqual([after.usual.rate_value, after.special.map((r) => [r.id, r.rate_value])], [500, [[flats.agdal, 700]]]);
});

/* ---------- the rate is frozen ---------- */

test("taux figé : le changer ne touche pas aux réservations déjà faites", async () => {
  const b = await book(people.carim);
  assert.deepEqual(await summary(b.id), [[people.carim, "booking", 12000, "pending"]], "10 % de 1 200, sans le ménage");
  await rate(people.carim, null, percent(5000));
  await rate(people.carim, flats.agdal, fixed(99900));
  await rate(null, null, percent(9000));
  assert.deepEqual(await summary(b.id), [[people.carim, "booking", 12000, "pending"]]);
  assert.equal((await getBooking(b.id)).fee, 12000);
  assert.equal((await book(people.carim)).fee, 99900, "la suivante a le nouveau taux");
});

test("dates ou prix changés : recalcul avec le taux enregistré", async () => {
  const b = await book(people.carim);
  await rate(people.carim, null, percent(5000));
  // One more night at the price of the site
  assert.ok((await changeBooking(b.id, { from: b.check_in, to: addDays(b.check_in, 3) }, admin)).ok);
  let now = await getBooking(b.id);
  assert.deepEqual([now.nights, now.stay_amount, now.cleaning, now.total, now.fee], [3, 1800, 150, 1950, 18000]);
  // An agreed price, cleaning included
  assert.ok((await changeBooking(b.id, { from: b.check_in, to: addDays(b.check_in, 3), price: 1501 }, admin)).ok);
  now = await getBooking(b.id);
  assert.deepEqual([now.stay_amount, now.cleaning, now.total, now.fee], [1351, 150, 1501, 13510]);
  assert.deepEqual(await summary(b.id), [[people.carim, "booking", 13510, "pending"]], "une seule ligne tant que rien n’est payé");
});

test("montant fixe : il ne dépend ni des dates ni du prix", async () => {
  const b = await book(people.omar);
  assert.ok((await changeBooking(b.id, { from: b.check_in, to: addDays(b.check_in, 4) }, admin)).ok);
  assert.equal((await getBooking(b.id)).fee, 20000);
});

test("sans affilié : aucune commission, à aucun moment", async () => {
  const b = await book(null);
  assert.deepEqual([b.referrer_id, b.fee, b.fee_type], [null, 0, null]);
  assert.ok((await changeBooking(b.id, { from: b.check_in, to: addDays(b.check_in, 3) }, admin)).ok);
  assert.equal(await cancelBooking(b.id, admin), null);
  assert.deepEqual(await all("SELECT * FROM commissions"), []);
});

/* ---------- statuses ---------- */

test("en attente pendant le séjour, acquise le jour du départ, payée si le propriétaire le note", async () => {
  const b = await book(people.carim);
  const state = async () => (await summary(b.id))[0][3];
  await run("UPDATE bookings SET check_in = ?, check_out = ? WHERE id = ?", addDays(today(), -2), addDays(today(), 1), b.id);
  assert.equal(await state(), "pending");
  assert.equal(await earnedDuring(today().slice(0, 7)), 0);
  assert.deepEqual(await payAll(people.carim), { error: "Cochez au moins une commission à payer." }, "rien n’est payé avant la fin du séjour");
  await run("UPDATE bookings SET check_out = ? WHERE id = ?", today(), b.id);
  assert.equal(await state(), "due");
  assert.equal(await earnedDuring(today().slice(0, 7)), 12000);
  assert.equal(await earnedDuring("2020-01"), 0);
  assert.equal((await payAll(people.carim)).amount, 12000);
  assert.equal(await earnedDuring(today().slice(0, 7)), 12000, "payée ou non, elle reste acquise");
  assert.equal(await state(), "paid");
  assert.deepEqual(await totals(people.carim), { due: 0, pending: 0, paid: 12000 });
  assert.deepEqual({ ...(await get("SELECT user_id, paid_on, amount, created_by FROM commission_payments")) }, { user_id: people.carim, paid_on: today(), amount: 12000, created_by: people.admin });
});

test("annulation avant paiement : la commission est annulée, il n’y a rien à reprendre", async () => {
  const b = await book(people.carim);
  assert.equal(await cancelBooking(b.id, admin), null);
  assert.deepEqual(await summary(b.id), [[people.carim, "booking", 12000, "cancelled"]]);
  assert.deepEqual(await totals(people.carim), { due: 0, pending: 0, paid: 0 });
  assert.equal((await getBooking(b.id)).fee, 0);
  assert.deepEqual(await payAll(people.carim), { error: "Cochez au moins une commission à payer." });
});

test("annulation après paiement : ajustement négatif, repris sur le paiement suivant", async () => {
  const b = await finish(await book(people.carim));
  await payAll(people.carim);
  assert.equal(await cancelBooking(b.id, admin), null);
  assert.deepEqual(await summary(b.id), [[people.carim, "booking", 12000, "paid"], [people.carim, "adjustment", -12000, "due"]]);
  assert.deepEqual(await totals(people.carim), { due: -12000, pending: 0, paid: 12000 });
  assert.deepEqual(await payAll(people.carim), { error: "Cochez au moins une commission à payer." }, "un remboursement seul n’est pas un paiement");

  const [next, small] = [await finish(await book(people.carim, { apartmentId: flats.ocean })), await finish(await book(people.carim, { price: 250 }))];
  const idOf = async (b2) => (await bookingLines(b2.id))[0].id;
  assert.match((await payCommissions(people.carim, [await idOf(small)], admin, cash)).error, /dépassent/, "10 DH ne couvrent pas 120 DH à reprendre");
  // 2 × 900 at 10 % is 180, less the 120 to take back, even though nobody ticked them
  assert.equal((await payCommissions(people.carim, [await idOf(next)], admin, cash)).amount, 6000);
  assert.deepEqual(await totals(people.carim), { due: 1000, pending: 0, paid: 18000 });
  assert.equal((await getBooking(b.id)).fee, 0, "la réservation annulée ne coûte plus rien");
  assert.equal((await commissionTotals()).find((p) => p.id === people.carim).bookings, 2, "et n’est plus comptée");
  assert.equal((await get("SELECT SUM(amount) AS n FROM commission_payments")).n, 18000, "les paiements et les lignes disent la même chose");
});

test("prix changé après paiement : seule la différence est ajoutée ou reprise", async () => {
  const b = await finish(await book(people.carim));
  await payAll(people.carim);
  await rate(people.carim, null, percent(5000));
  const dates = { from: addDays(today(), -3), to: addDays(today(), -1) };
  const change = async (price) => assert.ok((await changeBooking(b.id, { ...dates, price }, admin)).ok);
  await change(1650); // stay 1 500: 150, 30 more
  await change(1150); // stay 1 000: 100, 50 less than just before
  assert.deepEqual(await summary(b.id), [[people.carim, "booking", 12000, "paid"], [people.carim, "adjustment", 3000, "due"], [people.carim, "adjustment", -5000, "due"]]);
  assert.equal((await getBooking(b.id)).fee, 10000);
  assert.equal(await cancelBooking(b.id, admin), null);
  assert.equal((await summary(b.id)).at(-1)[2], -10000, "l’annulation reprend ce qui reste, pas plus");
  assert.equal((await getBooking(b.id)).fee, 0);
});

test("mauvaise personne corrigée après paiement : reprise chez l’une, nouvelle commission chez l’autre", async () => {
  const b = await finish(await book(people.carim));
  await payAll(people.carim);
  assert.equal(await setReferrer(b.id, people.omar, admin), null);
  assert.deepEqual(await summary(b.id), [[people.carim, "booking", 12000, "paid"], [people.carim, "adjustment", -12000, "due"], [people.omar, "booking", 20000, "due"]]);
  assert.equal((await getBooking(b.id)).fee, 20000);
  // And back again: the rate is the one of that day, and everything still adds up
  assert.equal(await setReferrer(b.id, people.carim, admin), null);
  assert.deepEqual((await summary(b.id)).slice(2), [[people.omar, "booking", 20000, "cancelled"], [people.carim, "booking", 12000, "due"]]);
  assert.deepEqual([await totals(people.carim), await totals(people.omar)], [{ due: 0, pending: 0, paid: 12000 }, { due: 0, pending: 0, paid: 0 }]);
  assert.deepEqual(await commissionLines(people.omar), [], "elle n’était pas à cette personne : elle quitte sa liste");
  assert.equal((await attributionLog(b.id)).length, 3);
});

test("un seul affilié par réservation, même avec deux corrections en même temps", async () => {
  const b = await book(null);
  await Promise.all([setReferrer(b.id, people.carim, admin), setReferrer(b.id, people.omar, admin)]);
  const open = (await bookingLines(b.id)).filter((l) => l.state !== "cancelled");
  assert.equal(open.length, 1);
  assert.equal(open[0].user_id, (await getBooking(b.id)).referrer_id);
});

test("deux paiements en même temps : la commission n’est payée qu’une fois", async () => {
  await finish(await book(people.carim));
  const answers = await Promise.all([payAll(people.carim), payAll(people.carim)]);
  assert.equal(answers.filter((a) => a.amount === 12000).length, 1);
  assert.equal((await all("SELECT id FROM commission_payments")).length, 1);
});

test("payer les commissions d’un autre par erreur : aucun effet", async () => {
  const line = (await bookingLines((await finish(await book(people.omar))).id))[0];
  assert.ok((await payCommissions(people.carim, [line.id, 999, NaN], admin, cash)).error);
  assert.equal((await totals(people.omar)).due, 20000);
});

/* ---------- changing a booking ---------- */

test("changer les dates : nuits, tâches et calendrier suivent, jamais sur celles d’un autre", async () => {
  const [a, b] = [await book(people.carim), await book(null)];
  const nightsOf = async (id) => (await all("SELECT night FROM nights WHERE booking_id = ? ORDER BY night", id)).map((r) => r.night);
  await run("UPDATE tasks SET done_at = '2026-01-01' WHERE booking_id = ? AND kind = 'cleaning'", a.id);
  assert.match((await changeBooking(a.id, { from: b.check_in, to: addDays(b.check_in, 1) }, admin)).error, /déjà prise/);
  assert.match((await changeBooking(a.id, { from: a.check_in, to: addDays(b.check_in, 1) }, admin)).error, /déjà prise/);
  assert.deepEqual(await nightsOf(a.id), [a.check_in, addDays(a.check_in, 1)], "un refus ne change rien");

  const from = addDays(a.check_in, 1); // overlaps its own nights
  assert.ok((await changeBooking(a.id, { from, to: addDays(from, 2) }, admin)).ok);
  assert.deepEqual(await nightsOf(a.id), [from, addDays(from, 1)]);
  assert.deepEqual((await all("SELECT kind, day FROM tasks WHERE booking_id = ? ORDER BY id", a.id)).map((t) => [t.kind, t.day]), [["arrival", from], ["departure", addDays(from, 2)], ["cleaning", a.check_out]], "une tâche déjà faite garde son jour");
  await run("INSERT INTO ical_nights VALUES (?, ?)", flats.agdal, addDays(from, 2));
  assert.match((await changeBooking(a.id, { from, to: addDays(from, 3) }, admin)).error, /déjà prise/, "Airbnb compte aussi");
  await run("DELETE FROM ical_nights");
  assert.match((await get("SELECT action FROM history ORDER BY id DESC LIMIT 1")).action, /modifiée : du .* 1.350.DH \(avant : du .* 1.350.DH\)/);
});

test("changer les dates : contrôles et long séjour au prix du mois", async () => {
  const b = await book(people.carim);
  for (const wrong of [{ from: "x", to: b.check_out }, { from: b.check_out, to: b.check_in }, { from: addDays(today(), -1), to: b.check_out }, { from: b.check_in, to: addDays(b.check_in, 401) }]) assert.match((await changeBooking(b.id, wrong, admin)).error, /dates/);
  assert.equal((await changeBooking(b.id, { from: b.check_in, to: b.check_out, price: b.total }, admin)).ok, "Rien n’a changé.");
  await run("UPDATE bookings SET paid = 1 WHERE id = ?", b.id);
  assert.match((await changeBooking(b.id, { from: b.check_in, to: b.check_out, price: 1500 }, admin)).ok, /réglé 1.350.DH : il reste 150.DH à encaisser/);
  assert.match((await changeBooking(b.id, { from: b.check_in, to: b.check_out, price: 1400 }, admin)).ok, /reste 100.DH à lui rendre/);

  const from = addDays(monday, 700);
  const { booking: long } = await createBooking({ apartmentId: flats.agdal, from, months: 1, guests: 2, name: "Long séjour", payment: "cash", source: "agence", user: admin, referrerId: people.carim });
  assert.equal(long.total, 12150);
  assert.ok((await changeBooking(long.id, { from, to: addMonths(from, 2) }, admin)).ok);
  assert.deepEqual([(await getBooking(long.id)).total, (await getBooking(long.id)).fee], [24150, 240000]);
  await cancelBooking(long.id, admin);
  assert.match((await changeBooking(long.id, { from, to: addMonths(from, 1) }, admin)).error, /annulée/);
});

/* ---------- who may do it ---------- */

const form = (values) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
};

test("seul le propriétaire règle les taux, paie et change une réservation", async () => {
  const b = await finish(await book(people.omar));
  const line = (await bookingLines(b.id))[0].id;
  const before = [await allRates(), await summary(b.id), await getBooking(b.id)];
  const tries = {
    saveRate: () => actions.saveRate(people.omar, null, form({ rate_type: "percent", rate_value: "90" })),
    "saveRate par défaut": () => actions.saveRate(null, null, form({ rate_type: "percent", rate_value: "90" })),
    removeRate: () => actions.removeRate(people.omar, null),
    pay: () => actions.pay(people.omar, null, form({ line, paid_on: today(), method: "cash", expected: "20000" })),
    editPayment: () => actions.editPayment(1, null, form({ paid_on: today(), method: "cash" })),
    changeStay: () => actions.changeStay(b.id, null, form({ from: b.check_in, to: b.check_out, price: "9000" })),
    assignReferrer: () => actions.assignReferrer(b.id, null, form({ referrer: people.carim })),
    cancel: () => actions.cancel(b.id),
  };
  for (const [who, home] of [["omar", teamDoor], ["carim", "/gestion"], ["aya", "/gestion"], [null, teamDoor]]) {
    if (who) await logIn(`${who}@test.local`, PASSWORD);
    for (const [name, attempt] of Object.entries(tries)) await assert.rejects(attempt, { message: `redirect ${home}` }, `${who} ${name}`);
    await logOut();
  }
  assert.deepEqual([await allRates(), await summary(b.id), await getBooking(b.id)], before);
  assert.equal(cookieJar.get("hellorabat-session"), undefined);
});

test("le taux par défaut se change, sans toucher aux réservations d’avant, mais ne se retire pas", async () => {
  await rate(null, null, percent(1500));
  const { id } = await joinAffiliates({ name: "Nora Nouvelle", email: "nora@test.local", phone: "0655555555", password: "mot de passe nora", lang: "fr" });
  const old = await book(id);
  assert.equal(old.fee, 18000);
  await logIn("admin@test.local", PASSWORD);
  assert.ok((await actions.removeRate(null, null)).error);
  assert.equal((await allRates()).find((r) => r.user_id === null).rate_value, 1500);
  assert.ok((await actions.saveRate(null, null, form({ rate_type: "percent", rate_value: "12" }))).ok);
  assert.deepEqual([(await getBooking(old.id)).fee, (await book(id)).fee], [18000, 14400]);
  assert.ok((await actions.saveRate(id, null, form({ rate_type: "percent", rate_value: "20" }))).ok);
  assert.deepEqual([(await getBooking(old.id)).fee, (await book(id)).fee, (await book(people.carim)).fee], [18000, 24000, 12000], "le sien, et personne d’autre");
});

test("saisie d’un taux : virgule, unité, limites", async () => {
  await logIn("admin@test.local", PASSWORD);
  const type = async (rate_value, rate_type = "percent") => {
    const answer = await actions.saveRate(people.carim, null, form({ rate_type, rate_value }));
    const saved = (await allRates()).find((r) => r.user_id === people.carim);
    return answer.error ? "refusé" : [saved.rate_type, saved.rate_value];
  };
  assert.deepEqual(await type("12,5"), ["percent", 1250]);
  assert.deepEqual(await type(" 7.15 % "), ["percent", 715]);
  assert.deepEqual(await type("1 250,50 DH", "fixed"), ["fixed", 125050]);
  assert.deepEqual(await type("0"), ["percent", 0]);
  assert.deepEqual(await type("100"), ["percent", 10000]);
  for (const wrong of ["", "-5", "100,01", "12,345", "1e2", "abc", "0x10", "Infinity"]) assert.equal(await type(wrong), "refusé", wrong);
  assert.equal(await type("100000,01", "fixed"), "refusé");
  assert.ok((await actions.saveRate(people.aya, null, form({ rate_type: "percent", rate_value: "5" }))).error, "l’accueil n’a pas de commission");
  assert.ok((await actions.saveRate(null, null, form({ rate_type: "percent", rate_value: "5", apartment: "999" }))).error);
});

test("chaque changement de taux est noté, avec l’ancien et le nouveau", async () => {
  await rate(null, null, percent(500));
  await rate(null, null, percent(500));
  await rate(null, null, percent(800));
  await rate(people.carim, flats.agdal, fixed(15000));
  await rate(people.carim, flats.agdal, null);
  const log = await all("SELECT author, user_id, apartment_id, old_value, new_value FROM affiliation_log WHERE kind = 'rate' ORDER BY id");
  const plain = (text) => text.replace(/[\u00a0\u202f]/g, " ");
  assert.deepEqual(log.map((l) => [l.author, l.user_id, l.apartment_id, plain(l.old_value), plain(l.new_value)]), [
    ["Admin Test", null, null, "", "5 %"], ["Admin Test", null, null, "5 %", "8 %"],
    ["Admin Test", people.carim, flats.agdal, "", "150 DH"], ["Admin Test", people.carim, flats.agdal, "150 DH", ""],
  ]);
});

test("nouvel affilié : son taux s’il est donné, sinon le taux par défaut", async () => {
  await logIn("admin@test.local", PASSWORD);
  await rate(null, null, percent(800));
  const add = async (name, rate_value) => {
    assert.ok((await actions.createPerson(null, form({ name, role: "courtier", rate_type: "percent", rate_value }))).ok, name);
    return (await ratesOf((await get("SELECT id FROM users WHERE name = ?", name)).id, [])).usual.rate_value;
  };
  assert.equal(await add("Avec Taux", "12,5"), 1250);
  assert.equal(await add("Sans Taux", ""), 800);
  assert.ok((await actions.createPerson(null, form({ name: "Faux Taux", role: "courtier", rate_type: "percent", rate_value: "120" }))).error);
  assert.equal(await get("SELECT id FROM users WHERE name = 'Faux Taux'"), undefined);
});

test("relevé : ses lignes seulement, sommes exactes", async () => {
  await rate(people.carim, null, percent(1255));
  await finish(await book(people.carim));
  const waiting = await book(people.carim);
  const gone = await book(people.carim);
  await cancelBooking(gone.id, admin);
  const other = await book(people.omar);
  const text = await (await statement({ id: people.carim, name: "Carim Commercial", code: "CARIM222" })).text();
  assert.ok(text.includes(waiting.ref) && !text.includes(other.ref));
  assert.match(text, /;1200;12,55.%;150,60;Acquise;/);
  assert.match(text, new RegExp(`${gone.ref};.*;0;Annulée;`));
  assert.match(text, /En attente \(DH\);150,60\r\nAcquis \(DH\);150,60\r\n$/);
  await payAll(people.carim);
  assert.match(await (await statement({ id: people.carim, name: "Carim Commercial", code: "CARIM222" })).text(), /Acquis \(DH\);150,60\r\nDont payé \(DH\);150,60/);
});
