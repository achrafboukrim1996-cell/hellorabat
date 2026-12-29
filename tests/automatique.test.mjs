// The affiliation from end to end, through the site's own forms, without the owner doing anything:
// sign-up, link, booking, end of the stay, commission earned. Then what changes or cancels it, and who is kept out.
import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";
import { openBox, sent } from "./boite.mjs";
import { cookieJar, nextWeekday, PASSWORD, people, useTestDatabase } from "./setup.mjs";

await useTestDatabase();
const visitor = await import("../app/actions.js");
const owner = await import("../app/gestion/actions.js");
const { addDays, today } = await import("../lib/dates.js");
const { sendDue } = await import("../lib/server/agenda.js");
const { currentAffiliate, currentClient, logIn, logOut, requireAffiliate } = await import("../lib/server/auth.js");
const { getBooking } = await import("../lib/server/bookings.js");
const { commissionLines } = await import("../lib/server/commissions.js");
const { all, get, run } = await import("../lib/server/db.js");
const { hashPassword } = await import("../lib/server/password.js");
const { clicksOf, openLink } = await import("../lib/server/referral.js");
const { saveSettings } = await import("../lib/server/settings.js");

const form = (values) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.append(name, value);
  return data;
};
const nadia = { name: "Nadia Affiliée", email: "nadia@affilie.test", phone: "06 22 22 22 22", password: "mot de passe nadia", terms: "on", temps: 9000, lang: "fr" };
const signUp = (more = {}) => visitor.becomeAffiliate(null, form({ ...nadia, ...more })).catch((e) => e.message);
const newBrowser = () => ["hellorabat-session", "hellorabat-apporteur", "hellorabat-clic"].forEach((name) => cookieJar.delete(name));

let week = 0;
const monday = await nextWeekday(0);
// A guest books two nights at Test Agdal on the site: 1 200 for the stay, 150 for the cleaning
async function guestBooks(more = {}) {
  const from = addDays(monday, 7 * week++);
  const before = (await get("SELECT COALESCE(MAX(id), 0) AS id FROM bookings")).id;
  await assert.rejects(() => visitor.reserve(null, form({ slug: "test-agdal", lang: "fr", from, to: addDays(from, 2), months: 0, guests: 2, total: 1350, name: "Client Discret", email: "client@test.local", phone: "0612345678", payment: "cash", ...more })), /reservation/);
  return getBooking((await get("SELECT id FROM bookings WHERE id > ?", before)).id);
}
const stayEnds = (b) => run("UPDATE bookings SET check_in = ?, check_out = ? WHERE id = ?", addDays(today(), -2), today(), b.id);
const commission = async (id) => (await commissionLines(id)).map((l) => [l.amount, l.state]);
const quiet = async (work) => {
  const { error } = console;
  console.error = () => {};
  try {
    return await work();
  } finally {
    console.error = error;
  }
};

afterEach(sent); // the site may still be writing once it has answered
beforeEach(async () => {
  for (const table of ["mails", "commissions", "commission_payments", "affiliate_clicks", "affiliation_log", "history", "nights", "bookings", "clients"]) await run(`DELETE FROM ${table}`);
  await run("DELETE FROM users WHERE email LIKE '%@affilie.test'");
  await saveSettings({ email: "agence@test.local" });
  newBrowser();
  globalThis.hellorabatTries?.clear();
  openBox();
  week = 0;
});

test("tout le parcours sans le propriétaire : inscription, lien, réservation, fin du séjour, 15 % acquis", async () => {
  assert.equal(await signUp(), "redirect /affilie");
  const me = await requireAffiliate(); // logged in by the form itself
  assert.match(me.code, /^NADIA\d{3}$/);
  assert.deepEqual((await sent()).map((m) => [m.to, m.subject]), [[nadia.email, "Bienvenue, votre compte affilié est actif"]]);

  newBrowser(); // the guest, on their own phone
  await openLink(me.code);
  const b = await guestBooks();
  assert.deepEqual([b.referrer_id, b.fee_type, b.fee_value, b.fee], [me.id, "percent", 1500, 18000], "15 % de 1 200, sans les 150 de ménage");
  assert.equal(await clicksOf(me.id), 1);
  assert.deepEqual(await commission(me.id), [[18000, "pending"]]);
  const told = (await sent()).find((m) => m.to === nadia.email);
  assert.equal(told.subject, "Nouvelle réservation : 180 DH de commission");
  for (const secret of ["Client Discret", "client@test.local", "0612345678"]) assert.ok(!`${told.text}${told.html}`.includes(secret), secret);

  await sendDue({ hour: 12 });
  assert.deepEqual((await sent()).filter((m) => m.to === nadia.email), [], "rien avant la fin du séjour");
  await stayEnds(b);
  assert.deepEqual(await commission(me.id), [[18000, "due"]]);
  await sendDue({ hour: 12 });
  await sendDue({ hour: 12 });
  assert.deepEqual((await sent()).filter((m) => m.to === nadia.email).map((m) => m.subject), ["180 DH de commission acquise"], "une seule fois");
  assert.deepEqual((await all("SELECT DISTINCT author FROM affiliation_log ORDER BY author")).map((r) => r.author), ["Lien partagé", "Nadia Affiliée"], "aucune action du propriétaire");
});

test("e-mails non réglés ou en panne : l’inscription et la commission marchent quand même, et la bienvenue part plus tard", async () => {
  delete process.env.SMTP_URL;
  assert.equal(await signUp(), "redirect /affilie");
  const first = await requireAffiliate();
  process.env.SMTP_URL = "smtp://127.0.0.1:1"; // nobody listens there
  newBrowser();
  await quiet(async () => {
    assert.equal(await signUp({ email: "lea@affilie.test", name: "Lea", phone: "0633333333" }), "redirect /affilie");
    await sent();
  });
  const second = await requireAffiliate();
  newBrowser();
  await openLink(second.code);
  const b = await quiet(async () => {
    const made = await guestBooks();
    await sent();
    return made;
  });
  await stayEnds(b);
  assert.deepEqual(await commission(second.id), [[18000, "due"]]);

  openBox(); // it works again
  await run("UPDATE mails SET next_try_at = '2026-01-01' WHERE next_try_at IS NOT NULL");
  await sendDue({ hour: 12 });
  const welcomes = (await sent()).filter((m) => m.subject.startsWith("Bienvenue")).map((m) => m.to);
  assert.deepEqual(welcomes, ["lea@affilie.test", first.email]);
});

test("annulée : la commission s’annule. Modifiée : elle se recalcule. Même après la fin du séjour", async () => {
  await signUp();
  const me = await requireAffiliate();
  newBrowser();
  await openLink(me.code);
  const [gone, moved, late] = [await guestBooks(), await guestBooks(), await guestBooks()];
  await stayEnds(late);
  await sent();
  newBrowser();
  await logIn("admin@test.local", PASSWORD);
  await owner.cancel(gone.id, null, form({ by: "client" }));
  assert.deepEqual((await sent()).filter((m) => m.to === nadia.email).map((m) => [m.subject, m.text.includes("180 DH")]), [[`Réservation ${gone.ref} annulée`, true]]);
  await owner.changeStay(moved.id, null, form({ from: moved.check_in, to: moved.check_out, price: "2150" }));
  assert.deepEqual((await sent()).filter((m) => m.to === nadia.email).map((m) => [m.subject, m.text.includes("300 DH")]), [[`Réservation ${moved.ref} modifiée : commission recalculée`, true]]);
  await owner.cancel(late.id, null, form({ by: "agence" }));
  const state = Object.fromEntries((await commissionLines(me.id)).map((l) => [l.ref, [l.state, l.amount]]));
  assert.deepEqual([state[gone.ref][0], state[moved.ref], state[late.ref][0]], ["cancelled", ["pending", 30000], "cancelled"]);
});

test("ce que le formulaire refuse, et ce qu’il ignore", async () => {
  const count = async () => (await get("SELECT COUNT(*) AS n FROM users")).n;
  const before = await count();
  for (const [more, error] of [[{ name: "N" }, "name"], [{ email: "nadia" }, "email"], [{ phone: "12" }, "phone"], [{ password: "court" }, "short"], [{ terms: "" }, "terms"], [{ terms: "1" }, "terms"], [{ website: "x" }, "busy"], [{ temps: 300 }, "busy"], [{ temps: "" }, "busy"], [{ temps: "abc" }, "busy"], [{ email: "admin@test.local" }, "known"], [{ email: "OMAR@test.local" }, "known"]]) assert.equal(await signUp(more), error, JSON.stringify(more));
  assert.equal(await count(), before);
  assert.equal(await currentAffiliate(), null);
  assert.deepEqual(await sent(), []);

  await signUp({ role: "admin", status: "active", rate_value: 9000, rate_type: "percent", code: "MOI999", active: 1, commission: 90 });
  const { role, code } = await get("SELECT role, code FROM users WHERE email = ?", nadia.email);
  assert.deepEqual([role, /^NADIA\d{3}$/.test(code)], ["courtier", true]);
  assert.deepEqual(await all("SELECT * FROM commission_rates WHERE user_id = (SELECT id FROM users WHERE email = ?)", nadia.email), []);
  newBrowser();
  assert.equal(await signUp({ email: "autre@affilie.test", phone: "+212 6 22 22 22 22" }), "phoneKnown");
});

test("trop d’inscriptions depuis le même endroit : on attend", async () => {
  const said = [];
  for (let i = 0; i < 10; i++) {
    newBrowser();
    said.push(await signUp({ email: `n${i}@affilie.test`, phone: `064444444${i}` }));
  }
  assert.deepEqual([said.filter((s) => s === "redirect /affilie").length, said.at(-1)], [8, "busy"]);
});

test("un client connecté devient affilié sans perdre son compte, et change un seul mot de passe", async () => {
  const { lastInsertRowid: client } = await run("INSERT INTO clients (name, email, phone, password, email_verified_at, created_at) VALUES ('Nadia', ?, '', ?, '2026-01-01', '2026-01-01')", nadia.email, await hashPassword("mot de passe client"));
  assert.equal(await signUp(), "guest", "sans être connecté, il faut le mot de passe du compte client");
  await logIn(nadia.email, "mot de passe client");
  assert.equal(await signUp(), "redirect /affilie");
  assert.deepEqual([(await requireAffiliate()).email, (await currentClient()).id], [nadia.email, client]);
  assert.equal(await visitor.saveAffiliatePassword(null, form({ current: "faux", password: "un nouveau mot de passe", lang: "fr" })), "current");
  assert.equal(await visitor.saveAffiliatePassword(null, form({ current: nadia.password, password: "un nouveau mot de passe", lang: "fr" })), "saved");
  await logOut();
  await logIn(nadia.email, "un nouveau mot de passe");
  assert.ok((await currentAffiliate()) && (await currentClient()));
});

test("ses informations : la ville et le RIB sont facultatifs, le numéro d’un autre est refusé", async () => {
  await signUp();
  const save = (more) => visitor.saveAffiliateDetails(null, form({ phone: "0622222222", city: "", bank: "", lang: "fr", ...more }));
  assert.equal(await save({}), "saved");
  assert.equal(await save({ bank: "123" }), "bank");
  assert.equal(await save({ phone: "" }), "phone");
  await run("UPDATE users SET phone = '0655555555' WHERE id = ?", people.omar);
  assert.equal(await save({ phone: "+212655555555" }), "phoneKnown");
  await run("UPDATE users SET phone = '' WHERE id = ?", people.omar);
});

test("le propriétaire suspend : le lien ne compte plus, ce qui est acquis reste acquis", async () => {
  await signUp();
  const me = await requireAffiliate();
  newBrowser();
  await openLink(me.code);
  await stayEnds(await guestBooks());
  newBrowser();
  await logIn("admin@test.local", PASSWORD);
  await owner.decideAffiliate(me.id, "suspended");
  newBrowser();
  await openLink(me.code);
  assert.equal((await guestBooks()).referrer_id, null);
  assert.deepEqual(await commission(me.id), [[18000, "due"]]);
  assert.equal(await signUp(), "known");
});

test("une personne ajoutée par le propriétaire : 15 % sans taux choisi, bienvenue, et un seul compte par téléphone", async () => {
  await logIn("admin@test.local", PASSWORD);
  const add = (more) => owner.createPerson(null, form({ role: "courtier", name: "Ali Ajouté", email: "ali@affilie.test", phone: "0666666666", rate_type: "percent", rate_value: "", ...more })).catch((e) => ({ thrown: e.message }));
  const answer = await add({});
  assert.ok(!answer.error, answer.error);
  const { id } = await get("SELECT id FROM users WHERE email = 'ali@affilie.test'");
  assert.deepEqual((await sent()).map((m) => [m.to, m.subject, m.text.includes("Votre taux : 15 %")]), [["ali@affilie.test", "Bienvenue, votre compte affilié est actif", true]]);
  assert.match((await add({ email: "ali2@affilie.test", phone: "+212666666666" })).error, /déjà/);
  newBrowser();
  await openLink((await get("SELECT code FROM users WHERE id = ?", id)).code);
  assert.equal((await guestBooks()).fee, 18000);
});
