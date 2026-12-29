// Affiliates: requests, the owner's decision, codes, and what each status opens.
import assert from "node:assert/strict";
import { test } from "node:test";
import { flats, nextWeekday, PASSWORD, people, useTestDatabase } from "./setup.mjs";

await useTestDatabase();
const { addDays } = await import("../lib/dates.js");
const { choosePassword, confirmEmail, forgotPassword, signUp } = await import("../lib/server/accounts.js");
const { getAffiliate, joinAffiliates, keepAffiliate, listAffiliates, readBank, saveOwnDetails, setAffiliateStatus, showBank, statusLog, waitingAffiliates } = await import("../lib/server/affiliates.js");
const { currentAffiliate, currentClient, currentUser, logIn, logOut, requireAffiliate, requireUser } = await import("../lib/server/auth.js");
const { createBooking } = await import("../lib/server/bookings.js");
const { allRates, commissionTotals, ratesOf } = await import("../lib/server/commissions.js");
const { all, get, run, tx } = await import("../lib/server/db.js");
const { statement } = await import("../lib/server/statement.js");

const admin = { id: people.admin, name: "Admin Test" };
const RIB = "111222333344445555666677";
const nadia = { name: "Nadia Affiliée", email: "nadia@test.local", phone: "0622222222", city: "Salé", bank: RIB, password: "mot de passe nadia", lang: "fr" };
const idOf = async (email) => (await get("SELECT id FROM users WHERE email = ?", email)).id;
const ask = async (more = {}) => {
  const person = { ...nadia, ...more };
  const { secret } = await joinAffiliates(person);
  await confirmEmail(secret, person.password);
  return idOf(person.email);
};
let week = 0;
const bookFor = async (referrerId) => {
  const from = addDays(await nextWeekday(0), 7 * week++);
  return (await createBooking({ apartmentId: flats.agdal, from, to: addDays(from, 2), guests: 2, name: "Client", phone: "0612345678", payment: "cash", source: "site", referrerId })).booking;
};

test("les courtiers d’avant : affiliés actifs, même mot de passe, même code, même taux", async () => {
  assert.deepEqual(await logIn("omar@test.local", PASSWORD), { who: "affiliate", id: people.omar });
  const me = await requireAffiliate();
  const { usual } = await ratesOf(me.id, []);
  assert.deepEqual([me.code, me.status, usual.rate_type, usual.rate_value], ["OMAR333", "active", "fixed", 20000]);
  assert.equal(await currentUser(), null, "jamais lu comme un membre de l’équipe");
  await assert.rejects(requireUser(), /redirect \/connexion/);
  await assert.rejects(requireUser("commissions"), /redirect \/connexion/);
  assert.equal((await bookFor(people.omar)).fee, 20000);
});

test("demande : en attente, sans code, sans espace, taux à 0 %", async () => {
  const { secret } = await joinAffiliates(nadia);
  const id = await idOf(nadia.email);
  assert.deepEqual(await logIn(nadia.email, nadia.password), { error: "unverified", who: "affiliate", id });
  assert.equal(await waitingAffiliates(), 0, "ne compte pas avant la confirmation de l’e-mail");
  assert.deepEqual(await confirmEmail(secret, "pas le bon mot"), { error: "password" });
  assert.deepEqual(await confirmEmail(secret, nadia.password), { who: "affiliate", id, waiting: true });
  assert.equal(await waitingAffiliates(), 1);

  assert.deepEqual(await logIn(nadia.email, nadia.password), { who: "affiliate", id });
  const me = await currentAffiliate();
  assert.deepEqual([me.status, me.code, (await ratesOf(id, [])).usual.rate_value], ["pending", null, 0]);
  await assert.rejects(requireAffiliate(), /redirect \/affilie/);
  await assert.rejects(requireAffiliate("ar"), /redirect \/ar\/affilie/);
  assert.equal(await currentUser(), null);
  assert.equal(await currentClient(), null);
  assert.equal((await bookFor(id)).referrer_id, null, "aucune réservation ne lui est comptée");
  assert.ok(!(await commissionTotals()).some((p) => p.id === id));
});

test("validation : l’espace s’ouvre, avec un code unique", async () => {
  const id = await idOf(nadia.email);
  assert.equal(await setAffiliateStatus(id, "active", admin), null);
  const { code } = await requireAffiliate();
  assert.match(code, /^NADIA\d{3}$/);
  assert.equal((await bookFor(id)).referrer_id, id);
  assert.match(await setAffiliateStatus(id, "active", admin), /déjà/);

  const codes = new Set([code]);
  for (let i = 0; i < 12; i++) {
    const other = await ask({ email: `nadia${i}@test.local` });
    await setAffiliateStatus(other, "active", admin);
    codes.add((await getAffiliate(other)).code);
  }
  assert.equal(codes.size, 13);
});

test("suspension : espace fermé et code sans effet, puis réactivation avec le même code", async () => {
  await logIn(nadia.email, nadia.password);
  const { id, code } = await requireAffiliate();
  assert.equal(await setAffiliateStatus(id, "suspended", admin), null);
  assert.equal((await currentAffiliate()).status, "suspended");
  await assert.rejects(requireAffiliate(), /redirect \/affilie/);
  assert.equal((await bookFor(id)).referrer_id, null);
  assert.ok((await commissionTotals()).some((p) => p.id === id), "ses anciennes commissions restent visibles pour le propriétaire");
  assert.equal(await setAffiliateStatus(id, "active", admin), null);
  assert.equal((await requireAffiliate()).code, code);
  assert.deepEqual((await statusLog(id)).map((l) => [l.author, l.old_value, l.new_value]), [
    ["Admin Test", "suspended", "active"], ["Admin Test", "active", "suspended"], ["Admin Test", "pending", "active"], ["Nadia Affiliée", "", "pending"],
  ]);
});

test("refus : espace fermé, sans code, et une nouvelle demande ne contourne pas le refus", async () => {
  const id = await ask({ email: "refus@test.local" });
  assert.equal(await setAffiliateStatus(id, "refused", admin), null);
  await logIn("refus@test.local", nadia.password);
  assert.equal((await currentAffiliate()).status, "refused");
  await assert.rejects(requireAffiliate(), /redirect \/affilie/);
  assert.equal((await getAffiliate(id)).code, null);
  assert.deepEqual(await joinAffiliates({ ...nadia, email: "refus@test.local" }), { known: true });
  assert.equal((await getAffiliate(id)).status, "refused");
});

test("changements impossibles refusés", async () => {
  const id = await ask({ email: "regles@test.local" });
  for (const status of ["suspended", "pending", "admin", "", null, {}]) assert.ok(await setAffiliateStatus(id, status, admin), String(status));
  assert.equal((await getAffiliate(id)).status, "pending");
  for (const other of [people.admin, people.carim, 9999, "x", null]) assert.match(await setAffiliateStatus(other, "active", admin), /introuvable/);
  assert.equal((await get("SELECT role FROM users WHERE id = ?", people.carim)).role, "commercial");
});

test("adresse déjà prise : aucun compte modifié, aucun rôle gagné", async () => {
  const before = await all("SELECT * FROM users ORDER BY id");
  for (const email of ["admin@test.local", "carim@test.local", nadia.email]) assert.deepEqual(await joinAffiliates({ ...nadia, email, password: "pirate pirate" }), { known: true });
  assert.deepEqual(await all("SELECT * FROM users ORDER BY id"), before);
});

test("demande au nom d’un autre : ni compte volé, ni RIB du pirate, ni client bloqué", async () => {
  const mine = "secret de la victime";
  const pirate = { ...nadia, email: "victime@test.local", password: "secret du pirate" };
  const { secret } = await joinAffiliates(pirate);
  assert.deepEqual(await confirmEmail(secret, mine), { error: "password" });

  // The address can still open a guest account, which comes first until the request is confirmed
  const guest = await signUp({ name: "Victime", email: pirate.email, phone: "", password: mine, lang: "fr" });
  assert.equal((await confirmEmail(guest.secret, mine)).who, "client");
  assert.equal((await choosePassword(await forgotPassword(pirate.email), mine)).who, "client");
  assert.equal((await logIn(pirate.email, mine)).who, "client");

  // Without a guest account, the link sent to the address opens the request, without the bank details typed by somebody else
  await joinAffiliates({ ...pirate, email: "seule@test.local" });
  const { who, id } = await choosePassword(await forgotPassword("seule@test.local"), mine);
  assert.equal(who, "affiliate");
  assert.equal((await getAffiliate(id)).bank, "");
  assert.deepEqual(await logIn("seule@test.local", "secret du pirate"), { error: "wrong" });
});

test("un client qui devient affilié avec le même mot de passe n’est jamais bloqué dehors", async () => {
  const both = { ...nadia, email: "double@test.local" };
  await confirmEmail((await signUp({ ...both, phone: "" })).secret, both.password);
  const { secret } = await joinAffiliates(both);
  assert.equal((await logIn(both.email, both.password)).who, "client", "avant la confirmation");
  await confirmEmail(secret, both.password);
  assert.equal((await logIn(both.email, both.password)).who, "affiliate", "après la confirmation");
});

test("mot de passe oublié : possible en attente, sans rien ouvrir", async () => {
  const id = await idOf("regles@test.local");
  assert.deepEqual(await choosePassword(await forgotPassword("regles@test.local"), "un nouveau mot de passe"), { who: "affiliate", id });
  await logIn("regles@test.local", "un nouveau mot de passe");
  await assert.rejects(requireAffiliate(), /redirect \/affilie/);
  assert.equal((await getAffiliate(id)).bank, RIB, "une adresse déjà confirmée garde son RIB");
});

test("RIB : vérifié, lisible, jamais dans un journal ni un relevé", async () => {
  assert.equal(readBank("111 222 3333444455556666 77"), RIB);
  assert.equal(readBank("ma64 1112 2233 3344 4455 5566 6677"), "MA64111222333344445555666677");
  assert.equal(readBank(""), "");
  for (const bad of ["123", "RIB à venir", `${RIB}8`, "<script>"]) assert.equal(readBank(bad), null, bad);
  assert.equal(showBank(RIB), "111 222 3333444455556666 77");

  await logIn(nadia.email, nadia.password);
  const me = await requireAffiliate();
  await saveOwnDetails(me, { phone: "0633333333", city: "Témara", bank: "999222333344445555666677" });
  assert.equal((await requireAffiliate()).bank, "999222333344445555666677");
  const written = JSON.stringify([await all("SELECT * FROM history"), await all("SELECT * FROM affiliation_log"), await (await statement(me)).text()]);
  assert.match(written, /RIB modifié/);
  assert.doesNotMatch(written, /\d{24}/);
});

test("un passage par l’équipe ne perd ni la ville ni le RIB", async () => {
  const id = await ask({ email: "aller-retour@test.local", bank: RIB, city: "Salé" });
  await tx((q) => keepAffiliate(q, id, { city: null, bank: null, active: true, joins: true, vouched: false }, admin));
  const back = await getAffiliate(id);
  assert.deepEqual([back.city, back.bank, back.status], ["Salé", RIB, "active"]);
  // Somebody of the team who was never an affiliate starts with an empty form
  await tx((q) => keepAffiliate(q, people.carim, { city: null, bank: null, active: true, joins: true, vouched: true }, admin));
  assert.deepEqual({ ...(await get("SELECT city, bank, status FROM affiliates WHERE user_id = ?", people.carim)) }, { city: "", bank: "", status: "active" });
  await run("DELETE FROM affiliates WHERE user_id = ?", people.carim);
});

test("ses informations : seule sa propre fiche change", async () => {
  const before = (await listAffiliates()).filter((p) => p.email !== nadia.email);
  const rates = await allRates();
  await saveOwnDetails(await requireAffiliate(), { phone: "0644444444", city: "Kénitra", bank: "", role: "admin", rate_type: "percent", rate_value: 9000, status: "active" });
  assert.deepEqual((await listAffiliates()).filter((p) => p.email !== nadia.email), before);
  const { role, phone } = await get("SELECT role, phone FROM users WHERE email = ?", nadia.email);
  assert.deepEqual([role, phone], ["courtier", "0644444444"]);
  assert.deepEqual(await allRates(), rates, "aucun taux ne change");
  await logOut();
  await assert.rejects(requireAffiliate("es"), /redirect \/es\/connexion/);
});

test("la dernière demande gagne tant que l’e-mail n’est pas confirmé, sans doublon", async () => {
  await joinAffiliates({ ...nadia, email: "deux@test.local", name: "Premier Essai" });
  await joinAffiliates({ ...nadia, email: "deux@test.local", name: "Second Essai", city: "Fès" });
  const rows = (await listAffiliates()).filter((p) => p.email === "deux@test.local");
  assert.deepEqual(rows.map((p) => [p.name, p.city, p.status]), [["Second Essai", "Fès", "pending"]]);
  await run("DELETE FROM users WHERE email = 'deux@test.local'");
});
