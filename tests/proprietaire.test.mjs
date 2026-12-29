// The owner's side: payments with a date, a means and a reference, the ranking, the files and the journal.
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { flats, nextWeekday, PASSWORD, people, useTestDatabase } from "./setup.mjs";

await useTestDatabase();
const actions = await import("../app/gestion/actions.js");
const { addDays, addMonths, today } = await import("../lib/dates.js");
const { logIn, logOut } = await import("../lib/server/auth.js");
const { setAffiliateStatus } = await import("../lib/server/affiliates.js");
const { cancelBooking, createBooking, setReferrer } = await import("../lib/server/bookings.js");
const { commissionLines, correctPayment, earnedDuring, everyLine, payCommissions, paymentsTo, ranking, setRate } = await import("../lib/server/commissions.js");
const { all, get, run, tx } = await import("../lib/server/db.js");
const { journal, journalFile, readKind } = await import("../lib/server/journal.js");
const { allCommissions, rankingFile, readRanking, statement } = await import("../lib/server/statement.js");

const admin = { id: people.admin, name: "Admin Test", role: "admin" };
const omar = { id: people.omar, name: "Omar Courtier", code: "OMAR333" };
const RIB = "123456789012345678901234";
const transfer = { paidOn: today(), method: "transfer", reference: "VIR-118" };
const rate = (userId, apartmentId, value) => tx((q) => setRate(q, admin, userId, apartmentId, value && { rate_type: "percent", rate_value: value }));
const flat = (text) => text.replace(/[\u00a0\u202f]/g, " ");

let week = 0;
const monday = await nextWeekday(0);
// Two nights at Test Agdal, 1 200 without the cleaning, so 120 at 10 %. The stay is over unless told otherwise.
async function book(referrerId, { over = true, ...more } = {}) {
  const from = addDays(monday, 14 * week++);
  const { booking, error } = await createBooking({ apartmentId: flats.agdal, from, to: addDays(from, 2), guests: 2, name: "Client Discret", phone: "0612345678", payment: "cash", source: "agence", user: admin, referrerId, ...more });
  assert.equal(error, undefined);
  if (over) await run("UPDATE bookings SET check_in = ?, check_out = ? WHERE id = ?", addDays(today(), -3), addDays(today(), -1), booking.id);
  return booking;
}
const dueOf = async (userId) => (await commissionLines(userId)).filter((l) => l.state === "due" && l.amount > 0).map((l) => l.id);
const payAll = async (userId, payment = transfer) => payCommissions(userId, await dueOf(userId), admin, payment);
const form = (values) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) for (const v of [value].flat()) data.append(name, v);
  return data;
};

beforeEach(async () => {
  for (const table of ["commissions", "commission_payments", "commission_rates", "affiliate_clicks", "affiliation_log", "history", "nights", "bookings"]) await run(`DELETE FROM ${table}`);
  week = 0;
  for (const id of [people.carim, people.omar]) await rate(id, null, 1000);
  await run("DELETE FROM affiliation_log");
  await run("UPDATE affiliates SET bank = ? WHERE user_id = ?", RIB, people.omar);
  await logOut();
  globalThis.hellorabatTries?.clear();
});

/* ---------- payments ---------- */

test("un paiement garde sa date, son mode et sa référence, et l’écrit au journal", async () => {
  await book(omar.id);
  const answer = await payAll(omar.id, { paidOn: "2026-01-15", method: "transfer", reference: "VIR-118" });
  const [{ id, ...payment }] = await paymentsTo(omar.id);
  assert.deepEqual(answer, { id, amount: 12000 });
  assert.deepEqual(payment, { paid_on: "2026-01-15", method: "transfer", reference: "VIR-118", amount: 12000 });
  assert.equal((await commissionLines(omar.id))[0].paid_on, "2026-01-15");
  const [line] = await journal();
  assert.deepEqual([line.author, line.about, line.before, flat(line.after)], ["Admin Test", "Paiement à Omar Courtier", "", "120 DH le 15 janvier 2026, Virement, réf. VIR-118"]);
  assert.match(flat((await get("SELECT action FROM history ORDER BY id DESC LIMIT 1")).action), /^Commissions payées à Omar Courtier : 120 DH le 15 janvier 2026/);
});

test("date impossible ou mode inconnu : rien n’est payé", async () => {
  await book(omar.id);
  for (const wrong of [{ paidOn: addDays(today(), 1) }, { paidOn: "2019-12-31" }, { paidOn: "2026-02-30" }, { paidOn: "" }, { paidOn: undefined }, { method: "" }, { method: "constructor" }, { method: undefined }]) {
    assert.ok((await payAll(omar.id, { ...transfer, ...wrong })).error, JSON.stringify(wrong));
  }
  assert.deepEqual([await paymentsTo(omar.id), (await commissionLines(omar.id))[0].state, (await journal()).filter((r) => r.about.startsWith("Paiement"))], [[], "due", []]);
});

test("le total a changé depuis l’affichage : rien n’est payé, le bon total est annoncé", async () => {
  const [a] = [await book(omar.id), await book(omar.id)];
  const seen = await dueOf(omar.id);
  await cancelBooking(a.id, admin); // meanwhile, in another window
  const answer = await payCommissions(omar.id, seen, admin, { ...transfer, expected: 24000 });
  assert.match(flat(answer.error), /maintenant de 120 DH/);
  assert.deepEqual(await paymentsTo(omar.id), []);
  assert.equal((await payCommissions(omar.id, seen, admin, { ...transfer, expected: 12000 })).amount, 12000);
});

test("formulaire du propriétaire : payer, puis corriger la date, le mode et la référence, jamais le montant", async () => {
  await book(omar.id);
  await book(omar.id);
  const [line, other] = await dueOf(omar.id);
  await logIn("admin@test.local", PASSWORD);
  const fields = { line, paid_on: today(), method: "cheque", reference: "  CHQ 77 " };
  assert.match((await actions.pay(omar.id, null, form(fields))).error, /total a changé/, "sans le total affiché, rien");
  assert.match((await actions.pay(omar.id, null, form({ ...fields, expected: 24000 }))).error, /total a changé/);
  assert.match(flat((await actions.pay(omar.id, null, form({ ...fields, expected: 12000 }))).ok), /^120 DH marqués comme payés/);
  const [paid] = await paymentsTo(omar.id);
  assert.deepEqual([paid.method, paid.reference, paid.amount], ["cheque", "CHQ 77", 12000]);
  assert.deepEqual(await dueOf(omar.id), [other], "seulement la ligne cochée");

  assert.deepEqual(await actions.editPayment(paid.id, null, form({ paid_on: "2026-03-02", method: "transfer", reference: "VIR-9", amount: "1", expected: "1", line: other })), { ok: "Paiement corrigé." });
  assert.deepEqual(await paymentsTo(omar.id), [{ id: paid.id, paid_on: "2026-03-02", method: "transfer", reference: "VIR-9", amount: 12000 }]);
  assert.deepEqual(await dueOf(omar.id), [other]);
  const [fix] = await journal("payment");
  assert.match(flat(fix.before), /Chèque, réf. CHQ 77/);
  assert.match(flat(fix.after), /120 DH le 2 mars 2026, Virement, réf. VIR-9/);
  assert.match((await actions.editPayment(paid.id, null, form({ paid_on: addDays(today(), 3), method: "cash" }))).error, /futur/);
  assert.match((await actions.editPayment(999, null, form({ paid_on: today(), method: "cash" }))).error, /introuvable/);
  assert.equal((await journal("payment")).length, 2);
  assert.equal(await correctPayment(paid.id, { paidOn: "2026-03-02", method: "transfer", reference: "VIR-9" }, admin), null);
  assert.equal((await journal("payment")).length, 2, "sans changement, rien au journal");
});

test("ancien paiement sans mode : affiché tel quel, puis complété", async () => {
  await run("INSERT INTO commission_payments (user_id, paid_on, method, amount, created_at) VALUES (?, '2025-05-05', '', 5000, '2025-05-05')", omar.id);
  const [old] = await paymentsTo(omar.id);
  assert.equal(await correctPayment(old.id, { paidOn: "2025-05-05", method: "cash" }, admin), null);
  const [line] = await journal("payment");
  assert.deepEqual([flat(line.before), flat(line.after)], ["50 DH le 5 mai 2025", "50 DH le 5 mai 2025, Espèces"]);
});

test("acquis ce mois : tout le monde, sans ce qui est annulé ni ce qui est en attente", async () => {
  await cancelBooking((await book(people.carim)).id, admin);
  await book(people.carim, { over: false });
  await book(omar.id);
  assert.equal(await earnedDuring(addDays(today(), -1).slice(0, 7)), 12000);
});

/* ---------- ranking ---------- */

test("classement : par chiffre d’affaires, sans les annulées, à égalité même rang", async () => {
  await book(people.carim, { price: 5150 });
  await book(omar.id);
  await cancelBooking((await book(omar.id, { price: 9000 })).id, admin);
  await run("INSERT INTO affiliate_clicks VALUES (?, '2026-01-10', 4), (?, '2026-02-10', 3)", omar.id, omar.id);
  const view = async (filter) => (await ranking(await everyLine(), filter)).map((p) => [p.rank, p.id, p.count, p.turnover, p.commissions, p.clicks]);
  assert.deepEqual(await view(), [[1, people.carim, 1, 500000, 50000, 0], [2, omar.id, 1, 120000, 12000, 7]]);
  assert.deepEqual(await view({ role: "courtier" }), [[1, omar.id, 1, 120000, 12000, 7]]);
  assert.deepEqual(await view({ period: "2026-01", role: "courtier" }), [[null, omar.id, 0, 0, 0, 4]], "sans séjour ce mois-là : pas de rang");
  await setReferrer((await book(omar.id, { price: 3950 })).id, omar.id, admin);
  assert.deepEqual((await view()).map(([rank, , , turnover]) => [rank, turnover]), [[1, 500000], [1, 500000]]);
});

test("classement : une personne qui n’est plus active n’y est que pour ce qu’elle a apporté", async () => {
  const order = async () => (await ranking(await everyLine())).map((p) => p.id);
  const setActive = (active) => run("UPDATE users SET active = ? WHERE id = ?", active, people.carim);
  await setActive(0);
  assert.deepEqual(await order(), [omar.id]);
  await setActive(1);
  await book(people.carim);
  await setActive(0);
  assert.deepEqual(await order(), [people.carim, omar.id]);
  await setActive(1);
});

test("filtres du classement et du journal : une adresse bricolée est ignorée", () => {
  assert.deepEqual(readRanking({ periode: "2026-13", role: "admin" }), { period: "", role: "" });
  assert.deepEqual(readRanking({ periode: "2026", role: "courtier" }), { period: "2026", role: "courtier" });
  assert.deepEqual([readKind({ type: "constructor" }), readKind({ type: ["rate"] }), readKind({}), readKind({ type: "rate" })], ["", "", "", "rate"]);
});

/* ---------- files ---------- */

test("fichiers Excel : tout le monde, avec mode et référence, jamais de RIB ni de client", async () => {
  const [mine, his] = [await book(omar.id), await book(people.carim, { over: false })];
  await payAll(omar.id);
  const text = async (response) => flat(await (await response).text());
  const everything = await text(allCommissions({}));
  assert.match(everything, /^Personne;Rôle;Référence;/);
  assert.match(everything, new RegExp(`Omar Courtier;Affilié;${mine.ref};Test Agdal;.*;1200;10 %;120;Payée;${today()};Virement;VIR-118;\r\n`));
  assert.match(everything, new RegExp(`;Commercial;${his.ref};.*;En attente;;;;\r\n`));
  assert.ok(!(await text(allCommissions({ etat: "paid" }))).includes(his.ref), "le même filtre que les relevés");
  assert.match(await text(statement(omar)), /;Payée;[\d-]+;Virement;VIR-118;\r\n/);
  assert.match(await text(rankingFile({ role: "courtier" })), /\r\n1;Omar Courtier;Affilié;OMAR333;1;1200;120;0\r\n$/);
  for (const file of [allCommissions({}), rankingFile({}), journalFile({}), statement(omar)]) {
    const content = await text(file);
    assert.ok(!content.includes(RIB) && !content.includes("Client Discret"));
  }
});

test("une référence écrite comme une formule reste du texte dans Excel", async () => {
  await book(omar.id);
  await payAll(omar.id, { ...transfer, reference: "=HYPERLINK(1)" });
  assert.match(await (await allCommissions({})).text(), /;'=HYPERLINK\(1\);/);
});

/* ---------- journal ---------- */

test("journal : taux, paiements, attributions et comptes, avec l’auteur, avant et après", async () => {
  await rate(null, null, 500);
  await rate(null, flats.ocean, 700);
  await rate(omar.id, flats.ocean, 1250);
  await rate(omar.id, null, null);
  await setAffiliateStatus(omar.id, "suspended", admin);
  await setAffiliateStatus(omar.id, "active", admin);
  const b = await book(null);
  await setReferrer(b.id, omar.id, admin);
  const rows = (await journal()).map((r) => [r.about, flat(r.before), flat(r.after)]);
  assert.deepEqual(rows, [
    [`Réservation ${b.ref}`, "Personne", "Omar Courtier"],
    ["Compte de Omar Courtier", "Suspendu", "Actif"],
    ["Compte de Omar Courtier", "Actif", "Suspendu"],
    ["Taux de Omar Courtier", "10 %", "Aucun"],
    ["Taux de Omar Courtier pour Test Océan", "Aucun", "12,5 %"],
    ["Taux pour Test Océan", "Aucun", "7 %"],
    ["Taux par défaut", "Aucun", "5 %"],
  ]);
  assert.equal((await journal("rate")).length, 4);
  assert.deepEqual((await journal("", 2, 1)).map((r) => r.after), ["Actif", "Suspendu"]);
  assert.ok((await all("SELECT author FROM affiliation_log")).every((r) => r.author === "Admin Test"));
  const file = await (await journalFile({ type: "rate" })).text();
  assert.equal(file.trim().split("\r\n").length, 5);
  assert.match(file, /\d{4}-\d\d-\d\d \d\d:\d\d;Admin Test;Taux par défaut;Aucun;5/);
});

test("supprimer un appartement qui a eu un taux : il est archivé, le journal reste lisible", async () => {
  await rate(null, flats.sale, 900);
  await rate(null, flats.sale, null);
  await logIn("admin@test.local", PASSWORD);
  await assert.rejects(() => actions.deleteApartment(flats.sale), { message: "redirect /gestion/appartements" });
  assert.equal((await get("SELECT status FROM apartments WHERE id = ?", flats.sale)).status, "archived");
  assert.ok((await journal("rate")).every((r) => r.about.startsWith("Taux pour ")));
  await assert.rejects(() => actions.deleteApartment(flats.sansPrix), { message: "redirect /gestion/appartements" });
  assert.equal(await get("SELECT id FROM apartments WHERE id = ?", flats.sansPrix), undefined, "sans réservation ni taux, il est supprimé");
});

test("un mois du classement suit la date de départ", async () => {
  const b = await book(omar.id);
  const month = addMonths(`${today().slice(0, 7)}-01`, -2).slice(0, 7);
  await run("UPDATE bookings SET check_in = ?, check_out = ? WHERE id = ?", addDays(`${month}-01`, -2), `${month}-01`, b.id);
  const at = async (period) => (await ranking(await everyLine(), { period })).find((p) => p.id === omar.id).count;
  assert.deepEqual([await at(month), await at(month.slice(0, 4)), await at("2001")], [1, 1, 0]);
});
