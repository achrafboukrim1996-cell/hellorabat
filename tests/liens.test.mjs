// The affiliates' links: who a booking is counted for, clicks, bookings made for a guest, corrections by the owner.
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { cookieJar, flats, nextWeekday, PASSWORD, people, useTestDatabase } from "./setup.mjs";

await useTestDatabase();
const { reserve } = await import("../app/actions.js");
const { addDays } = await import("../lib/dates.js");
const { joinAffiliates, setAffiliateStatus } = await import("../lib/server/affiliates.js");
const { logIn, logOut } = await import("../lib/server/auth.js");
const { attributionLog, cancelBooking, createBooking, getBooking, setReferrer } = await import("../lib/server/bookings.js");
const { setRate } = await import("../lib/server/commissions.js");
const { all, get, run, tx } = await import("../lib/server/db.js");
const { clicksOf, linkOf, openLink, referralDays, referrerOfVisitor } = await import("../lib/server/referral.js");
const { getSettings, saveSettings } = await import("../lib/server/settings.js");

const admin = { id: people.admin, name: "Admin Test" };
const LINK = "hellorabat-apporteur";
const newBrowser = () => ["hellorabat-session", LINK, "hellorabat-clic"].forEach((name) => cookieJar.delete(name));
beforeEach(() => {
  newBrowser();
  globalThis.hellorabatTries?.clear();
});

let week = 0;
const monday = await nextWeekday(0);
const nextStay = () => addDays(monday, 7 * week++);
// Sends the site's own booking form, 2 nights at Test Agdal: 2 × 600 + 150
async function sendForm(more = {}) {
  const data = new FormData();
  const from = more.from ?? nextStay();
  for (const [name, value] of Object.entries({ slug: "test-agdal", lang: "fr", from, to: addDays(from, 2), months: 0, guests: 2, total: 1350, name: "Client Test", phone: "0612345678", payment: "cash", ...more })) data.set(name, value);
  const before = (await get("SELECT COALESCE(MAX(id), 0) AS id FROM bookings")).id;
  const error = await reserve(null, data).catch((e) => (/^redirect \S*\/reservation\//.test(e.message) ? null : Promise.reject(e)));
  const made = await get("SELECT id FROM bookings WHERE id > ?", before);
  return { error, booking: made && (await getBooking(made.id)), from };
}

test("sans lien : la réservation est celle d’avant, comptée à personne", async () => {
  const { error, booking: b } = await sendForm();
  assert.equal(error, null);
  assert.deepEqual([b.referrer_id, b.fee_type, b.fee_value, b.fee, b.created_by, b.client_id, b.total, b.source], [null, null, null, 0, null, null, 1350, "site"]);
  assert.deepEqual(await attributionLog(b.id), []);
});

test("avec un lien : la réservation est comptée à la bonne personne, avec sa trace", async () => {
  await openLink("omar333");
  const { booking: b } = await sendForm();
  assert.deepEqual([b.referrer_id, b.fee, b.created_by], [people.omar, 20000, null]);
  assert.deepEqual((await attributionLog(b.id)).map((l) => [l.author, l.old_value, l.new_value]), [["Lien partagé", "", "Omar Courtier"]]);
});

test("le dernier lien ouvert l’emporte, un code inconnu ne change rien", async () => {
  await openLink("OMAR333");
  await openLink("CARIM222");
  assert.equal(await referrerOfVisitor(), people.carim);
  for (const code of ["INCONNU", "", "' OR 1=1 --"]) await openLink(code);
  assert.equal(await referrerOfVisitor(), people.carim);
  const { booking: b } = await sendForm();
  assert.equal(b.referrer_id, people.carim, "une seule personne par réservation");
});

test("clics : un par navigateur et par jour, sans les robots ni son propre lien", async () => {
  const before = await clicksOf(people.omar);
  await openLink("OMAR333");
  await openLink("OMAR333");
  assert.equal(await clicksOf(people.omar), before + 1);
  newBrowser();
  await openLink("OMAR333");
  assert.equal(await clicksOf(people.omar), before + 2);
  newBrowser();
  await openLink("OMAR333", true);
  assert.equal(await clicksOf(people.omar), before + 2, "l’aperçu d’un message n’est pas un clic");
  newBrowser();
  await logIn("omar@test.local", PASSWORD);
  await openLink("OMAR333");
  assert.equal(await clicksOf(people.omar), before + 2, "essayer son lien n’est pas un clic");
  await logOut();
});

test("WhatsApp : le numéro de l’agence dès le départ, puis celui des réglages, même effacé", async () => {
  assert.equal((await getSettings()).whatsapp, "+212615770179");
  await saveSettings({ whatsapp: "" });
  assert.equal((await getSettings()).whatsapp, "");
});

test("durée du lien : 30 jours, réglable, sans toucher aux autres réglages", async () => {
  assert.equal(await referralDays(), 30);
  await saveSettings({ whatsapp: "+212600000000", email: "a@test.local", phone: "", bank: "" });
  await saveSettings({ referral_days: "7" });
  assert.equal(await referralDays(), 7);
  await saveSettings({ whatsapp: "+212611111111", email: "a@test.local", phone: "", bank: "" });
  assert.equal(await referralDays(), 7);
  assert.equal((await getSettings()).whatsapp, "+212611111111");
  assert.equal(linkOf("https://site.test", "OMAR333"), "https://site.test/?ref=OMAR333");
  assert.equal(linkOf("https://site.test", "OMAR333", "/appartements/test-agdal"), "https://site.test/appartements/test-agdal?ref=OMAR333");
});

test("réservation faite par l’affilié : à son compte, même après le lien d’un autre", async () => {
  await openLink("CARIM222");
  await logIn("omar@test.local", PASSWORD);
  const { booking: b } = await sendForm({ agent: 1, name: "Client D’Omar" });
  assert.deepEqual([b.referrer_id, b.created_by, b.client_id, b.fee, b.guest_name, b.source], [people.omar, people.omar, null, 20000, "Client D’Omar", "site"]);
  assert.deepEqual((await attributionLog(b.id)).map((l) => l.author), ["Omar Courtier"]);
});

test("réservation faite par l’affilié : mêmes contrôles que pour un client", async () => {
  await logIn("omar@test.local", PASSWORD);
  const { from } = await sendForm({ agent: 1 });
  assert.equal((await sendForm({ agent: 1, from })).error, "taken");
  const free = nextStay();
  assert.equal((await sendForm({ agent: 1, from: free, to: addDays(free, 1) })).error, "minimum");
  assert.equal((await sendForm({ agent: 1, from: free, guests: 9 })).error, "guests");
  assert.equal((await sendForm({ agent: 1, from: free, total: 100 })).error, "changed", "il ne choisit pas le prix");
  assert.equal((await sendForm({ agent: 1, from: "2020-01-06", to: "2020-01-08" })).error, "dates");
  assert.equal((await sendForm({ agent: 1, from: free, name: "" })).error, "name");
});

test("champs ajoutés au formulaire : sans aucun effet", async () => {
  const forged = { referrer: people.omar, referrer_id: people.omar, referrerId: people.omar, commission: 9999, rate_value: 100, rate_type: "percent", price: 1, created_by: people.omar, user: people.omar };
  const { booking: b } = await sendForm(forged);
  assert.deepEqual([b.referrer_id, b.fee, b.fee_value, b.created_by, b.total], [null, 0, null, null, 1350]);
  await logIn("omar@test.local", PASSWORD);
  const { booking: c } = await sendForm({ ...forged, agent: 1, referrer: people.carim, referrer_id: people.carim });
  assert.deepEqual([c.referrer_id, c.fee, c.fee_type, c.fee_value, c.total], [people.omar, 20000, "fixed", 20000, 1350]);
});

test("session terminée : l’affilié est prévenu, rien n’est réservé sans lui", async () => {
  const { error, booking } = await sendForm({ agent: 1 });
  assert.deepEqual([error, booking], ["login", undefined]);
});

test("suspendu : ni réservation à son compte, ni lien, ni clic", async () => {
  const lea = { name: "Lea Affiliée", email: "lea@test.local", phone: "0622222222", password: "mot de passe lea", lang: "fr" };
  const { id } = await joinAffiliates(lea);
  await logIn(lea.email, lea.password);
  assert.equal((await sendForm({ agent: 1 })).booking.referrer_id, id);
  await logOut();
  const { code } = await get("SELECT code FROM users WHERE id = ?", id);
  await openLink(code);
  assert.equal(await clicksOf(id), 1);

  await setAffiliateStatus(id, "suspended", admin);
  assert.equal((await sendForm()).booking.referrer_id, null, "le lien ouvert avant ne compte plus");
  newBrowser();
  await openLink("CARIM222");
  await openLink(code);
  assert.equal(await referrerOfVisitor(), people.carim, "il ne remplace pas le lien d’un autre");
  assert.equal(await clicksOf(id), 1);
  await logIn(lea.email, lea.password);
  assert.equal((await sendForm({ agent: 1 })).error, "login");
  assert.equal((await sendForm({ name: "Client Test" })).booking.referrer_id, people.carim);
  await logOut();
});

/* ---------- their own stays ---------- */

test("l’affilié qui réserve pour lui-même : la réservation est faite, sans commission", async () => {
  await run("UPDATE users SET phone = '+212 661-23-45-67' WHERE id = ?", people.omar);
  const none = async (more, why) => {
    const { error, booking: b } = await sendForm(more);
    assert.equal(error, null, why);
    assert.deepEqual([b.referrer_id, b.fee, b.status], [null, 0, "confirmed"], why);
    assert.deepEqual(await all("SELECT id FROM commissions WHERE booking_id = ?", b.id), [], why);
    const { action } = await get("SELECT action FROM history WHERE action LIKE ? ORDER BY id DESC", `Réservation ${b.ref} créée%`);
    assert.match(action, /Sans commission pour Omar Courtier/, why);
  };
  await openLink("OMAR333");
  await none({ phone: "06 61 23 45 67" }, "par son lien, avec son téléphone");
  await none({ phone: "00212661234567" }, "le même numéro écrit autrement");
  await none({ email: " OMAR@test.local " }, "par son lien, avec son e-mail");
  assert.equal((await sendForm({ name: "Omar Courtier" })).booking.referrer_id, people.omar, "un client peut porter le même nom");

  await logIn("omar@test.local", PASSWORD);
  await none({ agent: 1, name: "  omar   COURTIER" }, "depuis son espace, à son nom");
  await none({ agent: 1, phone: "0661234567" }, "depuis son espace, avec son téléphone");
  await none({ phone: "0661234567", name: "Un Ami" }, "connecté, par la page ordinaire");
  assert.equal((await sendForm({ agent: 1 })).booking.referrer_id, people.omar, "un vrai client compte toujours");
  await logOut();
});

test("connecté à son compte client : son lien ne lui rapporte rien non plus", async () => {
  const mina = { name: "Mina Double", email: "mina@test.local", phone: "0622222233", password: "mot de passe mina", lang: "fr" };
  await run("INSERT INTO clients (name, email, phone, password, email_verified_at, created_at) VALUES (?, 'mina.perso@test.local', '06 22 22 22 33', ?, '2026-01-01', '2026-01-01')", mina.name, (await get("SELECT password FROM users WHERE id = ?", people.omar)).password);
  const { code } = await get("SELECT code FROM users WHERE id = ?", (await joinAffiliates(mina)).id);
  await openLink(code);
  assert.equal((await logIn("mina.perso@test.local", PASSWORD)).who, "client");
  assert.equal((await sendForm({ name: "Mina", phone: "0699999999", email: "autre@test.local" })).booking.referrer_id, null);
  await logOut();
});

test("un affilié qui réserve pour lui par le lien d’un autre : la commission va à l’autre", async () => {
  await openLink("CARIM222");
  await logIn("omar@test.local", PASSWORD);
  const { booking: b } = await sendForm({ agent: 1, phone: "0661234567" });
  assert.deepEqual([b.referrer_id, b.fee], [people.carim, 12000]);
  await logOut();
});

test("un commercial réserve pour l’agence : la règle ne le concerne pas", async () => {
  const from = nextStay();
  const { booking: b } = await createBooking({ apartmentId: flats.agdal, from, to: addDays(from, 2), guests: 2, name: "Carim Commercial", email: "carim@test.local", phone: "", payment: "cash", source: "agence", referrerId: people.carim, user: { id: people.carim, name: "Carim Commercial" } });
  assert.equal(b.referrer_id, people.carim);
});

test("correction par le propriétaire : jamais sur le propre séjour de l’affilié", async () => {
  const { booking: b } = await sendForm({ phone: "0661234567" });
  assert.match(await setReferrer(b.id, people.omar, admin), /pour soi/);
  assert.equal((await getBooking(b.id)).referrer_id, null);
  await run("UPDATE users SET phone = '' WHERE id = ?", people.omar);
});

test("correction par le propriétaire : une seule personne, chaque changement est gardé", async () => {
  await openLink("CARIM222");
  const { id } = (await sendForm()).booking;
  assert.equal(await setReferrer(id, people.omar, admin), null);
  assert.deepEqual([(await getBooking(id)).referrer_id, (await getBooking(id)).fee], [people.omar, 20000]);
  assert.equal(await setReferrer(id, null, admin), null);
  assert.deepEqual([(await getBooking(id)).referrer_id, (await getBooking(id)).fee], [null, 0]);
  assert.equal(await setReferrer(id, people.carim, admin), null);
  assert.deepEqual((await attributionLog(id)).map((l) => `${l.author} : ${l.old_value} > ${l.new_value}`), ["Admin Test :  > Carim Commercial", "Admin Test : Omar Courtier > ", "Admin Test : Carim Commercial > Omar Courtier", "Lien partagé :  > Carim Commercial"]);
});

test("correction : le même nom garde le taux du jour de la réservation", async () => {
  const from = nextStay();
  const { booking: b } = await createBooking({ apartmentId: flats.agdal, from, to: addDays(from, 2), guests: 2, name: "Client", phone: "0612345678", payment: "cash", source: "site", referrerId: people.carim });
  const rate = (rate_value) => tx((q) => setRate(q, admin, people.carim, null, { rate_type: "percent", rate_value }));
  await rate(5000);
  assert.equal(await setReferrer(b.id, people.carim, admin), null);
  assert.equal((await getBooking(b.id)).fee, 12000);
  assert.equal((await attributionLog(b.id)).length, 1);
  await rate(1000);
});

test("correction refusée : personne suspendue ou étrangère, réservation annulée ou inconnue", async () => {
  const { booking: b } = await sendForm();
  const lea = (await get("SELECT id FROM users WHERE email = 'lea@test.local'")).id;
  for (const id of [lea, people.aya, people.admin, 999]) assert.ok(await setReferrer(b.id, id, admin), String(id));
  assert.equal((await getBooking(b.id)).referrer_id, null);
  assert.ok(await setReferrer(99999, people.omar, admin));
  await cancelBooking(b.id, admin);
  assert.ok(await setReferrer(b.id, people.omar, admin));
  assert.deepEqual(await attributionLog(b.id), []);
  assert.equal((await all("SELECT id FROM affiliation_log WHERE kind = 'attribution' AND booking_id IS NULL")).length, 0);
});
