// Common login, guest accounts, confirmation and forgotten password.
import assert from "node:assert/strict";
import { test } from "node:test";
import { cookieJar, flats, nextWeekday, PASSWORD, people, useTestDatabase } from "./setup.mjs";

await useTestDatabase();
const { addDays } = await import("../lib/dates.js");
const { choosePassword, confirmEmail, forgotPassword, newLink, readLink, signUp } = await import("../lib/server/accounts.js");
const { currentAffiliate, currentClient, currentUser, logIn, logOut, requireUser } = await import("../lib/server/auth.js");
const { clientBookings, createBooking } = await import("../lib/server/bookings.js");
const { all, get, run } = await import("../lib/server/db.js");

const sara = { name: "Sara Cliente", email: "sara@test.local", phone: "0611111111", password: "mot de passe sara", lang: "fr" };
const forget = () => globalThis.hellorabatTries.clear();

test("les comptes d’avant se connectent avec le même mot de passe et le même rôle", async () => {
  for (const who of Object.keys(people)) {
    const affiliate = who === "omar";
    assert.deepEqual(await logIn(`  ${who.toUpperCase()}@test.local `, PASSWORD), { who: affiliate ? "affiliate" : "user", id: people[who] });
    assert.equal((await (affiliate ? currentAffiliate() : currentUser())).id, people[who]);
    assert.equal(await currentClient(), null);
  }
  await logOut();
  assert.equal(await currentUser(), null);
});

test("inscription : pas d’accès avant d’avoir confirmé l’e-mail", async () => {
  const { secret } = await signUp(sara);
  assert.ok(secret);
  assert.equal((await logIn(sara.email, sara.password)).error, "unverified");
  assert.deepEqual(await confirmEmail(secret, "un autre mot de passe"), { error: "password" });
  const account = await confirmEmail(secret, sara.password);
  assert.equal(account.who, "client");
  assert.deepEqual(await confirmEmail(secret, sara.password), { error: "expired" }, "le lien ne sert qu’une fois");
  assert.equal((await logIn(sara.email, sara.password)).who, "client");
  assert.equal((await currentClient()).email, sara.email);
});

test("la porte de l’équipe refuse les autres comptes, sans fermer celui qui est ouvert", async () => {
  await logIn("omar@test.local", PASSWORD);
  assert.deepEqual(await logIn("omar@test.local", PASSWORD, { team: true }), { error: "team" });
  assert.deepEqual(await logIn(sara.email, sara.password, { team: true }), { error: "team" });
  assert.deepEqual(await logIn("omar@test.local", "faux", { team: true }), { error: "wrong" }, "rien n’est dit sans le bon mot de passe");
  assert.equal((await currentAffiliate()).id, people.omar);
  assert.deepEqual(await logIn("admin@test.local", PASSWORD, { team: true }), { who: "user", id: people.admin });
  assert.deepEqual([(await currentUser()).id, await currentAffiliate()], [people.admin, null]);
  await logOut();
});

test("un client connecté n’est jamais lu comme un membre de l’équipe", async () => {
  await run("UPDATE clients SET id = ? WHERE email = ?", people.admin, sara.email).catch(() => {}); // same number as the administrator
  assert.equal((await logIn(sara.email, sara.password)).who, "client");
  assert.equal(await currentUser(), null);
  await assert.rejects(requireUser(), /redirect \/connexion/);
  await assert.rejects(requireUser("settings"), /redirect \/connexion/);
});

test("aucun mot de passe ni lien en clair dans la base", async () => {
  const secret = await newLink("password", "user", people.admin);
  const stored = JSON.stringify([await all("SELECT * FROM clients"), await all("SELECT * FROM client_sessions"), await all("SELECT * FROM account_tokens"), await all("SELECT * FROM sessions")]);
  for (const clear of [sara.password, secret, cookieJar.get("hellorabat-session").value]) assert.ok(!stored.includes(clear));
});

test("adresse déjà prise : aucun compte créé ni modifié, équipe comprise", async () => {
  const before = await all("SELECT * FROM clients");
  assert.deepEqual(await signUp({ ...sara, password: "pirate pirate" }), { known: true });
  assert.deepEqual(await signUp({ ...sara, email: "admin@test.local" }), { known: true });
  assert.deepEqual(await all("SELECT * FROM clients"), before);
});

test("inscription au nom d’un autre : le vrai propriétaire de l’adresse garde la main", async () => {
  const victim = { ...sara, email: "victime@test.local", password: "secret de la victime" };
  await signUp(victim);
  const { secret } = await signUp({ ...victim, password: "secret du pirate" });
  assert.deepEqual(await confirmEmail(secret, victim.password), { error: "password" }, "la victime ne confirme pas le compte du pirate");
  const link = await forgotPassword(victim.email);
  const { id } = await choosePassword(link, victim.password);
  assert.deepEqual(await logIn(victim.email, "secret du pirate"), { error: "wrong" });
  assert.deepEqual(await logIn(victim.email, victim.password), { who: "client", id });
});

test("mot de passe oublié : équipe et clients, une seule fois, une heure", async () => {
  await logIn("carim@test.local", PASSWORD);
  assert.ok(await currentUser());
  const first = await forgotPassword("carim@test.local");
  const second = await forgotPassword("carim@test.local");
  assert.equal(await readLink("password", first), undefined, "un nouveau lien annule l’ancien");
  assert.equal(await readLink("email", second), undefined, "un lien ne sert pas à autre chose");
  assert.deepEqual(await choosePassword(second, "court"), { error: "short" });
  assert.deepEqual(await choosePassword(second, "nouveau mot de passe"), { who: "user", id: people.carim });
  assert.equal(await currentUser(), null, "les appareils connectés sont déconnectés");
  assert.deepEqual(await choosePassword(second, "encore un autre"), { error: "expired" });
  assert.deepEqual(await logIn("carim@test.local", PASSWORD), { error: "wrong" });
  assert.equal((await logIn("carim@test.local", "nouveau mot de passe")).id, people.carim);
  assert.equal((await get("SELECT role FROM users WHERE id = ?", people.carim)).role, "commercial");

  const old = await forgotPassword("carim@test.local");
  await run("UPDATE account_tokens SET expires_at = '2026-01-01'");
  assert.deepEqual(await choosePassword(old, "nouveau mot de passe"), { error: "expired" });
  assert.equal(await forgotPassword("personne@test.local"), null);
});

test("accès coupé : ni connexion ni nouveau mot de passe", async () => {
  const link = await forgotPassword("aya@test.local");
  await run("UPDATE users SET active = 0 WHERE id = ?", people.aya);
  assert.deepEqual(await logIn("aya@test.local", PASSWORD), { error: "wrong" });
  assert.deepEqual(await choosePassword(link, "nouveau mot de passe"), { error: "expired" });
  assert.equal(await forgotPassword("aya@test.local"), null);
  await run("UPDATE users SET active = 1 WHERE id = ?", people.aya);
});

test("blocage après dix échecs, remis à zéro par une connexion réussie", async () => {
  forget();
  for (let i = 0; i < 9; i++) assert.deepEqual(await logIn("omar@test.local", "faux"), { error: "wrong" });
  assert.equal((await logIn("omar@test.local", PASSWORD)).id, people.omar);
  for (let i = 0; i < 10; i++) assert.deepEqual(await logIn("omar@test.local", "faux"), { error: "wrong" });
  assert.deepEqual(await logIn("omar@test.local", PASSWORD), { error: "locked" }, "même le bon mot de passe attend");
  assert.equal((await logIn("admin@test.local", PASSWORD)).id, people.admin, "les autres comptes ne sont pas bloqués");
  forget();
});

test("mon compte : ses réservations, et jamais celles d’un autre", async () => {
  const me = await get("SELECT id, email FROM clients WHERE email = ?", sara.email);
  const other = await get("SELECT id, email FROM clients WHERE email = 'victime@test.local'");
  const from = await nextWeekday(0);
  const book = (week, more) => createBooking({ apartmentId: flats.agdal, from: addDays(from, week * 7), to: addDays(from, week * 7 + 2), guests: 2, name: "Client", phone: "0612345678", payment: "cash", source: "site", ...more }).then((r) => r.booking.ref);
  const connected = await book(1, { clientId: me.id });
  const sameAddress = await book(0, { email: "SARA@test.local" });
  const others = await book(2, { clientId: other.id, email: sara.email });
  await book(3, {});
  assert.deepEqual((await clientBookings(me)).map((b) => b.ref), [sameAddress, connected]);
  assert.deepEqual((await clientBookings(other)).map((b) => b.ref), [others]);
});
