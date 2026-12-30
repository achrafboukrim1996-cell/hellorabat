// Affiliates: signing up, codes, one account per person, what the owner may decide, and what each status opens.
import assert from "node:assert/strict";
import { test } from "node:test";
import { flats, nextWeekday, PASSWORD, people, useTestDatabase } from "./setup.mjs";

await useTestDatabase();
const { addDays } = await import("../lib/dates.js");
const { choosePassword, confirmEmail, forgotPassword, signUp } = await import("../lib/server/accounts.js");
const { getAffiliate, joinAffiliates, keepAffiliate, listAffiliates, phoneTaken, readBank, removeAffiliate, saveOwnDetails, setAffiliateStatus, showBank, statusLog } = await import("../lib/server/affiliates.js");
const { currentAffiliate, currentClient, currentUser, logIn, logOut, requireAffiliate, requireUser } = await import("../lib/server/auth.js");
const { createBooking } = await import("../lib/server/bookings.js");
const { allRates, commissionTotals, ratesOf } = await import("../lib/server/commissions.js");
const { all, get, run, tx } = await import("../lib/server/db.js");
const { statement } = await import("../lib/server/statement.js");

const admin = { id: people.admin, name: "Admin Test" };
const RIB = "111222333344445555666677";
const nadia = { name: "Nadia Affiliée", email: "nadia@test.local", phone: "0622222222", password: "mot de passe nadia", lang: "fr" };
const idOf = async (email) => (await get("SELECT id FROM users WHERE email = ?", email)).id;
let number = 655000000;
const nextPhone = () => `0${number++}`;
const ask = async (more = {}) => {
  const { id, error } = await joinAffiliates({ ...nadia, phone: nextPhone(), ...more });
  assert.equal(error, undefined);
  return id;
};
// As the site left them when the owner answered every request
const before = async (id, status) => {
  await run("UPDATE affiliates SET status = ? WHERE user_id = ?", status, id);
  await run("UPDATE users SET active = 0, code = NULL WHERE id = ?", id);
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

test("inscription : actif tout de suite, avec son code, son espace et 15 %, sans confirmer d’e-mail", async () => {
  const { id, client } = await joinAffiliates(nadia);
  assert.equal(client, null);
  assert.deepEqual(await logIn(nadia.email, nadia.password), { who: "affiliate", id });
  const me = await requireAffiliate();
  const { usual } = await ratesOf(id, []);
  assert.match(me.code, /^NADIA\d{3}$/);
  assert.deepEqual([me.status, usual.rate_type, usual.rate_value], ["active", "percent", 1500]);
  assert.ok((await getAffiliate(id)).terms_at, "la date où les conditions ont été acceptées");
  assert.equal(await currentUser(), null);
  assert.equal(await currentClient(), null);
  assert.deepEqual([(await bookFor(id)).referrer_id, (await commissionTotals()).find((p) => p.id === id).pending], [id, 18000]);

  const codes = new Set([me.code]);
  for (let i = 0; i < 12; i++) codes.add((await getAffiliate(await ask({ email: `nadia${i}@test.local` }))).code);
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
    ["Admin Test", "suspended", "active"], ["Admin Test", "active", "suspended"], ["Nadia Affiliée", "", "active"],
  ]);
});

test("refusé ou suspendu : une nouvelle inscription ne le contourne pas, ni par l’e-mail ni par le téléphone", async () => {
  const phone = "0677000001";
  const id = await ask({ email: "refus@test.local", phone });
  await before(id, "refused");
  await logIn("refus@test.local", nadia.password);
  assert.equal((await currentAffiliate()).status, "refused");
  await assert.rejects(requireAffiliate(), /redirect \/affilie/);
  await assert.rejects(requireAffiliate("ar"), /redirect \/ar\/affilie/);
  assert.equal((await bookFor(id)).referrer_id, null);
  assert.deepEqual(await joinAffiliates({ ...nadia, phone: nextPhone(), email: "refus@test.local" }), { error: "known" });
  assert.deepEqual(await joinAffiliates({ ...nadia, email: "autre@test.local", phone: "+212 677-000-001" }), { error: "phoneKnown" });
  assert.equal((await getAffiliate(id)).status, "refused");
  assert.equal(await setAffiliateStatus(id, "active", admin), null, "le propriétaire peut encore lui ouvrir l’espace");
  assert.match((await requireAffiliate()).code, /^NADIA\d{3}$/);
});

test("changements impossibles refusés", async () => {
  const id = await ask({ email: "regles@test.local" });
  for (const status of ["active", "refused", "pending", "admin", "", null, {}]) assert.ok(await setAffiliateStatus(id, status, admin), String(status));
  assert.equal((await getAffiliate(id)).status, "active");
  for (const other of [people.admin, people.carim, 9999, "x", null]) assert.match(await setAffiliateStatus(other, "active", admin), /introuvable/);
  assert.equal((await get("SELECT role FROM users WHERE id = ?", people.carim)).role, "commercial");
});

test("adresse déjà prise : aucun compte modifié, aucun rôle gagné", async () => {
  const old = await all("SELECT * FROM users ORDER BY id");
  for (const email of ["admin@test.local", "carim@test.local", nadia.email]) assert.deepEqual(await joinAffiliates({ ...nadia, phone: nextPhone(), email, password: "pirate pirate" }), { error: "known" });
  assert.deepEqual(await all("SELECT * FROM users ORDER BY id"), old);
});

test("un seul compte par téléphone, quelle que soit la façon de l’écrire", async () => {
  await ask({ email: "tel@test.local", phone: "06 61 00 00 07" });
  for (const phone of ["0661000007", "+212 661 000 007", "00212661000007", "+212 (0)661-00-00-07", "212661000007"]) assert.deepEqual(await joinAffiliates({ ...nadia, email: "tel2@test.local", phone }), { error: "phoneKnown" }, phone);
  await ask({ email: "france@test.local", phone: "+33 6 61 00 00 07" });
  assert.equal(await phoneTaken({ get, all }, "", 0), false, "personne n’a « pas de numéro »");
  // Two forms sent at the same moment open one account
  const twice = await Promise.all([1, 2].map(() => joinAffiliates({ ...nadia, email: "vite@test.local", phone: "0661000099" })));
  assert.deepEqual(twice.map((r) => r.error ?? "ouvert").sort(), ["known", "ouvert"]);
});

test("inscription avec l’adresse d’un autre : la vraie personne reprend le compte, sans le RIB du pirate", async () => {
  const mine = "secret de la victime";
  const pirate = { email: "seule@test.local", password: "secret du pirate" };
  const id = await ask(pirate);
  await logIn(pirate.email, pirate.password);
  await saveOwnDetails(await requireAffiliate(), { phone: "0688888888", city: "", bank: RIB });
  assert.deepEqual(await signUp({ name: "Victime", email: pirate.email, phone: "", password: mine, lang: "fr" }), { known: true });
  assert.deepEqual(await choosePassword(await forgotPassword(pirate.email), mine), { who: "affiliate", id, client: null });
  assert.equal(await currentAffiliate(), null, "l’appareil du pirate est déconnecté");
  assert.equal((await getAffiliate(id)).bank, "");
  assert.deepEqual(await logIn(pirate.email, pirate.password), { error: "wrong" });
  assert.equal((await logIn(pirate.email, mine)).id, id);
});

test("un client qui devient affilié garde ses deux espaces, et personne ne peut le faire à sa place", async () => {
  const both = { ...nadia, email: "double@test.local", phone: nextPhone() };
  const { id: client } = await confirmEmail((await signUp({ ...both, phone: "" })).secret, both.password);
  await logOut();
  assert.deepEqual(await joinAffiliates({ ...both, password: "secret du pirate" }), { error: "guest" });
  assert.equal(await get("SELECT 1 FROM users WHERE email = ?", both.email), undefined);
  assert.deepEqual(await joinAffiliates({ ...both, password: "secret du pirate", guest: { id: client + 1 } }), { error: "guest" }, "connecté avec un autre compte");

  const joined = await joinAffiliates(both);
  assert.equal(joined.client, client);
  assert.deepEqual(await logIn(both.email, both.password), { who: "affiliate", id: joined.id });
  assert.deepEqual([(await currentAffiliate()).id, (await currentClient()).id], [joined.id, client], "une connexion ouvre les deux");
  assert.deepEqual(await choosePassword(await forgotPassword(both.email), "le nouveau des deux"), { who: "affiliate", id: joined.id, client });
  assert.deepEqual([await currentAffiliate(), await currentClient()], [null, null]);
  await logIn(both.email, "le nouveau des deux");
  assert.deepEqual([(await currentAffiliate()).id, (await currentClient()).id], [joined.id, client]);
  await logOut();
  assert.deepEqual([await currentAffiliate(), await currentClient()], [null, null], "et se déconnecter ferme les deux");
});

test("mot de passe oublié : possible même suspendu, sans rien ouvrir", async () => {
  const id = await idOf("regles@test.local");
  await run("UPDATE affiliates SET bank = ?, email_verified_at = '2026-01-01' WHERE user_id = ?", RIB, id);
  await setAffiliateStatus(id, "suspended", admin);
  assert.equal((await choosePassword(await forgotPassword("regles@test.local"), "un nouveau mot de passe")).id, id);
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
  await saveOwnDetails(await requireAffiliate(), { phone: "0633333333", city: "", bank: RIB });
  const me = await requireAffiliate();
  await saveOwnDetails(me, { phone: "0633333333", city: "Témara", bank: "999222333344445555666677" });
  assert.equal((await requireAffiliate()).bank, "999222333344445555666677");
  const written = JSON.stringify([await all("SELECT * FROM history"), await all("SELECT * FROM affiliation_log"), await (await statement(me)).text()]);
  assert.match(written, /RIB modifié/);
  assert.doesNotMatch(written, /\d{24}/);
});

test("un passage par l’équipe ne perd ni la ville ni le RIB", async () => {
  const id = await ask({ email: "aller-retour@test.local" });
  await run("UPDATE affiliates SET city = 'Salé', bank = ? WHERE user_id = ?", RIB, id);
  await tx((q) => keepAffiliate(q, id, { city: null, bank: null, active: true, joins: true, vouched: false }, admin));
  const back = await getAffiliate(id);
  assert.deepEqual([back.city, back.bank, back.status], ["Salé", RIB, "active"]);
  // Somebody of the team who was never an affiliate starts with an empty form
  await tx((q) => keepAffiliate(q, people.carim, { city: null, bank: null, active: true, joins: true, vouched: true }, admin));
  assert.deepEqual({ ...(await get("SELECT city, bank, status FROM affiliates WHERE user_id = ?", people.carim)) }, { city: "", bank: "", status: "active" });
  await run("DELETE FROM affiliates WHERE user_id = ?", people.carim);
});

test("ses informations : seule sa propre fiche change", async () => {
  assert.equal(await saveOwnDetails(await requireAffiliate(), { phone: "+212 688 888 888", city: "", bank: "" }), "phoneKnown", "le numéro d’un autre");
  const others = (await listAffiliates()).filter((p) => p.email !== nadia.email);
  const rates = await allRates();
  await saveOwnDetails(await requireAffiliate(), { phone: "0644444444", city: "Kénitra", bank: "", role: "admin", rate_type: "percent", rate_value: 9000, status: "active" });
  assert.deepEqual((await listAffiliates()).filter((p) => p.email !== nadia.email), others);
  const { role, phone } = await get("SELECT role, phone FROM users WHERE email = ?", nadia.email);
  assert.deepEqual([role, phone], ["courtier", "0644444444"]);
  assert.deepEqual(await allRates(), rates, "aucun taux ne change");
  await logOut();
  await assert.rejects(requireAffiliate("es"), /redirect \/es\/connexion/);
});

test("supprimer : le compte et ses données privées s’effacent, les réservations et les commissions restent", async () => {
  const { journal } = await import("../lib/server/journal.js");
  const gone = { ...nadia, name: "Yasmine Partie", email: "partie@test.local", phone: "0677777777" };
  const { id } = await joinAffiliates(gone);
  const booking = await bookFor(id);
  const { code } = await getAffiliate(id);
  await run("UPDATE affiliates SET city = 'Salé', bank = ? WHERE user_id = ?", RIB, id);
  await run("INSERT INTO mails (event, user_id, recipient, message, next_try_at, created_at) VALUES ('affilies/essai', ?, ?, '{}', '2999-01-01', '2026-01-01')", id, gone.email);
  await logIn(gone.email, gone.password);

  assert.equal(await removeAffiliate(id, admin), "Suspendez d’abord ce compte.");
  assert.ok(await getAffiliate(id), "un compte actif ne bouge pas");
  await setAffiliateStatus(id, "suspended", admin);
  const [bookings, lines] = [await all("SELECT * FROM bookings"), await all("SELECT * FROM commissions")];
  assert.equal(await removeAffiliate(id, admin), null);

  assert.equal(await currentAffiliate(), null, "sa session est fermée");
  assert.deepEqual(await logIn(gone.email, gone.password), { error: "wrong" });
  assert.equal(await forgotPassword(gone.email), null);
  assert.equal(await getAffiliate(id), undefined);
  assert.ok((await listAffiliates()).every((p) => p.id !== id));
  assert.equal(await get("SELECT id FROM users WHERE code = ? AND active = 1", code), undefined, "son lien ne compte plus");
  assert.equal(await get("SELECT 1 FROM affiliates WHERE user_id = ?", id), undefined, "ni ville ni RIB");
  assert.equal(await get("SELECT 1 FROM mails WHERE user_id = ? AND next_try_at IS NOT NULL", id), undefined, "plus aucun e-mail à envoyer");
  const left = JSON.stringify([await all("SELECT * FROM users"), await all("SELECT * FROM mails"), await all("SELECT * FROM history"), await all("SELECT * FROM affiliation_log")]);
  for (const secret of [gone.email, gone.phone]) assert.ok(!left.includes(secret), secret);

  assert.deepEqual([await all("SELECT * FROM bookings"), await all("SELECT * FROM commissions")], [bookings, lines]);
  const total = (await commissionTotals()).find((p) => p.id === id);
  assert.deepEqual([total.name, total.bookings, total.pending], [gone.name, 1, booking.fee]);
  const [line] = await journal("status");
  assert.deepEqual([line.about, line.before, line.after], ["Compte de Yasmine Partie", "Suspendu", "Supprimé"]);
  assert.equal(await removeAffiliate(id, admin), "Affilié introuvable.", "une seule fois");

  const again = await joinAffiliates(gone);
  assert.ok(again.id && again.id !== id, "peut s’inscrire de nouveau");
  assert.notEqual((await getAffiliate(again.id)).code, code);
  assert.equal((await commissionTotals()).find((p) => p.id === again.id).pending, 0, "sans reprendre l’ancien compte");
});

test("supprimer : sans réservation, la personne n’est plus nulle part dans les commissions", async () => {
  const id = await ask({ email: "vide@test.local", name: "Vide Sansrien" });
  assert.ok((await commissionTotals()).some((p) => p.id === id));
  await setAffiliateStatus(id, "suspended", admin);
  assert.equal(await removeAffiliate(id, admin), null);
  assert.ok((await commissionTotals()).every((p) => p.id !== id));
});

test("supprimer : le propriétaire seulement, et jamais quelqu’un de l’équipe", async () => {
  const actions = await import("../app/gestion/actions.js");
  const id = await ask({ email: "gardee@test.local", name: "Gardée Bien" });
  await setAffiliateStatus(id, "suspended", admin);
  for (const [who, to] of [["carim", "/gestion"], ["aya", "/gestion"], ["omar", "/connexion?espace=equipe"]]) {
    await logIn(`${who}@test.local`, PASSWORD);
    await assert.rejects(actions.deleteAffiliate(id), { message: `redirect ${to}` }, who);
  }
  await logOut();
  await assert.rejects(actions.deleteAffiliate(id), { message: "redirect /connexion?espace=equipe" });
  assert.equal((await getAffiliate(id)).status, "suspended");

  await logIn("admin@test.local", PASSWORD);
  for (const other of [people.carim, people.admin, 9999, "x"]) assert.deepEqual(await actions.deleteAffiliate(other), { error: "Affilié introuvable." });
  await assert.rejects(actions.deleteAffiliate(id), { message: "redirect /gestion/affilies" });
  assert.equal(await getAffiliate(id), undefined);
  // The page was still open in another tab: saving it does not bring the account back
  const form = new FormData();
  for (const [name, value] of Object.entries({ name: "Gardée Bien", role: "courtier", email: "gardee@test.local", phone: "" })) form.set(name, value);
  assert.deepEqual(await actions.savePerson(id, null, form), { error: "Ce compte a été supprimé." });
  await logOut();
});
