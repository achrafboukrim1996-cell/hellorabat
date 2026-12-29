// The e-mails about affiliation: who gets them, in which language, and what they never say.
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { openBox, plain, sent } from "./boite.mjs";
import { flats, nextWeekday, PASSWORD, people, useTestDatabase } from "./setup.mjs";

await useTestDatabase();
const visitor = await import("../app/actions.js");
const owner = await import("../app/gestion/actions.js");
const { confirmEmail } = await import("../lib/server/accounts.js");
const { joinAffiliates } = await import("../lib/server/affiliates.js");
const { logIn, logOut } = await import("../lib/server/auth.js");
const { cancelBooking, createBooking } = await import("../lib/server/bookings.js");
const { commissionLines, setRate, sumOf } = await import("../lib/server/commissions.js");
const { addDays, today } = await import("../lib/dates.js");
const { get, run, tx } = await import("../lib/server/db.js");
const { saveSettings } = await import("../lib/server/settings.js");

/* ---------- people and bookings ---------- */

const RIB = "123456789012345678901234";
const admin = { id: people.admin, name: "Admin Test", role: "admin" };
const site = "http://localhost:3000";
const form = (values) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) for (const v of [value].flat()) data.append(name, v);
  return data;
};
const rate = (userId, type, value) => tx((q) => setRate(q, admin, userId, null, { rate_type: type, rate_value: value }));
const asOwner = () => logIn("admin@test.local", PASSWORD);

async function ask(lang, { confirmed = true } = {}) {
  const person = { name: "Nadia <b>Affiliée</b>", email: `${lang}@affilie.test`, phone: "0622222222", city: "Salé", bank: RIB, password: "mot de passe nadia", lang };
  const { secret } = await joinAffiliates(person);
  if (confirmed) await confirmEmail(secret, person.password);
  return get("SELECT id, email FROM users WHERE email = ?", person.email);
}
async function accepted(lang, options) {
  const person = await ask(lang, options);
  await asOwner();
  await owner.decideAffiliate(person.id, "active");
  return { ...person, ...(await get("SELECT code FROM users WHERE id = ?", person.id)) };
}

let week = 0;
const monday = await nextWeekday(0);
// Two nights at Test Agdal: 1 200 without the cleaning
async function book(referrerId, more = {}) {
  const from = addDays(monday, 14 * week++);
  const { booking, error } = await createBooking({ apartmentId: flats.agdal, from, to: addDays(from, 2), guests: 2, name: "Client Discret", email: "client@test.local", phone: "0612345678", payment: "cash", source: "agence", user: admin, referrerId, ...more });
  assert.equal(error, undefined);
  return booking;
}
const over = (b) => run("UPDATE bookings SET check_in = ?, check_out = ? WHERE id = ?", addDays(today(), -3), addDays(today(), -1), b.id);
const pay = async (userId, more = {}) => {
  const due = (await commissionLines(userId)).filter((l) => l.state === "due");
  return owner.pay(userId, null, form({ line: due.map((l) => l.id), expected: sumOf(due, "due"), paid_on: "2026-01-15", method: "transfer", reference: "VIR-118", ...more }));
};

beforeEach(async () => {
  for (const table of ["commissions", "commission_payments", "commission_rates", "affiliation_log", "history", "nights", "mails", "bookings"]) await run(`DELETE FROM ${table}`);
  await run("DELETE FROM users WHERE email LIKE '%@affilie.test'");
  openBox();
  await saveSettings({ email: "agence@test.local" });
  await logOut();
  globalThis.hellorabatTries?.clear();
  week = 0;
});

/* ---------- account accepted ---------- */

test("compte validé : un e-mail avec le code, le lien et l’espace, jamais le RIB", async () => {
  const nadia = await accepted("fr");
  const [mail, ...more] = await sent();
  assert.deepEqual([mail.to, mail.replyTo, mail.subject, more], [nadia.email, "agence@test.local", "Bienvenue, votre compte affilié est actif", []]);
  for (const part of [`Votre code : ${nadia.code}\n`, `Votre lien à partager\n${site}/?ref=${nadia.code}\n`, `${site}/affilie\n`]) assert.ok(mail.text.includes(part), part);
  assert.ok(!mail.text.includes("Votre taux"), "pas encore de taux : la ligne n’est pas écrite");
  for (const secret of [RIB, "<b>", "Affiliée"]) assert.ok(!`${mail.text}${mail.html}`.includes(secret), secret);
});

test("refusé, suspendu, réactivé : chaque décision a son e-mail, une seule fois, et seul le propriétaire décide", async () => {
  const [a, b] = [await ask("fr"), await ask("en")];
  await logIn("carim@test.local", PASSWORD);
  await assert.rejects(() => owner.decideAffiliate(a.id, "active"), { message: "redirect /gestion" });
  await asOwner();
  assert.deepEqual(await sent(), []);
  const decide = async (id, status) => {
    await owner.decideAffiliate(id, status);
    return (await sent()).map((m) => [m.to, m.subject]);
  };
  assert.deepEqual(await decide(a.id, "refused"), [[a.email, "Votre demande d'affiliation HelloRabat"]]);
  assert.deepEqual(await decide(b.id, "active"), [[b.email, "Your affiliate account is open | HelloRabat"]], "dans sa langue, comme avant");
  assert.deepEqual(await decide(b.id, "active"), [], "un second clic");
  assert.deepEqual(await decide(b.id, "suspended"), [[b.email, "Votre compte affilié est suspendu"]]);
  assert.deepEqual(await decide(b.id, "active"), [[b.email, "Your affiliate account is open | HelloRabat"]]);
  assert.deepEqual(await decide(a.id, "active"), [[a.email, "Bienvenue, votre compte affilié est actif"]]);
  await decide(a.id, "suspended");
  assert.deepEqual(await decide(a.id, "active"), [[a.email, "Votre compte affilié est de nouveau actif"]]);
});

test("adresse jamais confirmée : rien ne lui est écrit, ni compte, ni réservation, ni paiement", async () => {
  const nadia = await accepted("fr", { confirmed: false });
  await rate(nadia.id, "percent", 1000);
  await over(await book(nadia.id, { email: "" }));
  await owner.assignReferrer((await book(null, { email: "" })).id, null, form({ referrer: nadia.id }));
  assert.equal(plain((await pay(nadia.id)).ok), "120 DH marqués comme payés.", "et le propriétaire ne lit pas qu’un e-mail part");
  assert.deepEqual(await sent(), []);
});

/* ---------- a booking ---------- */

test("réservation par le lien : le client, l’agence et l’affilié ont chacun leur e-mail", async () => {
  const nadia = await accepted("fr");
  await rate(nadia.id, "percent", 1000);
  await sent();
  await logOut();
  globalThis.testCookies.set("hellorabat-apporteur", nadia.code);
  const from = await nextWeekday(0, 200);
  await assert.rejects(() => visitor.reserve(null, form({ slug: "test-agdal", from, to: addDays(from, 2), months: 0, guests: 2, name: "Client Discret", email: "client@test.local", phone: "0612345678", note: "Lit bébé", total: 1350, payment: "cash", lang: "fr" })), /redirect \/reservation/);
  globalThis.testCookies.delete("hellorabat-apporteur");
  const mails = await sent();
  assert.deepEqual(mails.map((m) => m.to), ["agence@test.local", "client@test.local", nadia.email]);
  const { ref, access_key } = await get("SELECT ref, access_key FROM bookings");
  assert.equal(mails[1].subject, "Réservation confirmée : Test Agdal");
  assert.ok(mails[1].text.includes(`/reservation/${ref}?cle=${access_key}`) && mails[1].text.includes("Bonjour Client,"));
  const mine = mails[2];
  assert.equal(mine.subject, "Nouvelle réservation : 120 DH de commission");
  assert.match(mine.text, new RegExp(`Votre commission : 120 DH\nVotre taux : 10 %\nPrix du séjour : 1 200 DH\nAppartement : Test Agdal\nDates : .*\nRéférence : ${ref}\n`), mine.text);
  for (const secret of ["Client Discret", "client@test.local", "0612345678", "Lit bébé", access_key]) assert.ok(!`${mine.text}${mine.html}`.includes(secret), secret);
});

test("réservation faite par l’affilié pour son client : il y retrouve le nom du client", async () => {
  const nadia = await accepted("fr");
  await rate(nadia.id, "fixed", 20000);
  await sent();
  await logIn(nadia.email, "mot de passe nadia");
  const from = await nextWeekday(0, 200);
  await assert.rejects(() => visitor.reserve(null, form({ slug: "test-agdal", from, to: addDays(from, 2), months: 0, guests: 2, name: "Client De Nadia", phone: "0612345678", total: 1350, payment: "cash", lang: "fr", agent: "1" })), /redirect/);
  const mails = await sent();
  assert.deepEqual(mails.map((m) => m.to), ["agence@test.local", nadia.email], "le client n’a pas donné d’adresse");
  assert.match(mails[1].text, /Votre commission : 200 DH\nVotre taux : 200 DH\nAppartement : Test Agdal\nClient : Client De Nadia\n/, "un montant fixe ne se compte pas sur le séjour");
});

test("réservation sans affilié : les deux mêmes e-mails qu’avant", async () => {
  const { mailBooking } = await import("../lib/server/mail.js");
  assert.equal(await mailBooking(await book(null)), true);
  const mails = await sent();
  assert.deepEqual(mails.map((m) => m.to), ["agence@test.local", "client@test.local"]);
  assert.ok(!mails[0].text.includes("Apporteur"));
});

test("attribution corrigée : la nouvelle personne est prévenue, pas l’ancienne, et une seule fois", async () => {
  const nadia = await accepted("fr");
  await rate(nadia.id, "percent", 500);
  await sent();
  const b = await book(people.omar);
  assert.equal((await owner.assignReferrer(b.id, null, form({ referrer: nadia.id }))).ok, "Enregistré. Un e-mail part à Nadia <b>Affiliée</b>.");
  const [mail, ...more] = await sent();
  assert.deepEqual([mail.to, more], [nadia.email, []]);
  assert.match(mail.text, /Votre commission : 60 DH\nVotre taux : 5 %\nPrix du séjour : 1 200 DH/);
  assert.ok(!mail.text.includes("Client Discret"));
  assert.equal((await owner.assignReferrer(b.id, null, form({ referrer: nadia.id }))).ok, "Enregistré.", "déjà à cette personne");
  assert.equal((await owner.assignReferrer(b.id, null, form({ referrer: "" }))).ok, "Enregistré.");
  assert.ok((await owner.assignReferrer(b.id, null, form({ referrer: 999 }))).error);
  assert.deepEqual(await sent(), []);
});

/* ---------- a payment ---------- */

test("commission payée : montant, date, mode et référence, jamais le RIB ni le client", async () => {
  const nadia = await accepted("fr");
  await rate(nadia.id, "percent", 1000);
  await sent();
  const [a, b] = [await book(nadia.id), await book(nadia.id)];
  for (const x of [a, b]) await over(x);
  assert.equal(plain((await pay(nadia.id)).ok), "240 DH marqués comme payés. Un e-mail part à cette personne.");
  const [mail, ...more] = await sent();
  assert.deepEqual(more, []);
  assert.equal(mail.subject, "Paiement envoyé : 240 DH");
  assert.match(mail.text, /Montant versé : 240 DH\nDate du paiement : 15 janvier 2026\nMode de paiement : Virement\nRéférence du paiement : VIR-118\n\nVoir le détail : http:\/\/localhost:3000\/affilie#paiements/);
  assert.ok(!mail.text.includes(RIB) && !mail.text.includes("Client Discret"));
  assert.ok((await pay(nadia.id)).error, "rien de plus à payer");
  assert.deepEqual(await sent(), [], "un second clic n’envoie rien");
});

test("paiement avec une retenue : le montant annoncé est celui qui est versé. Tout retenu : pas d’e-mail", async () => {
  const nadia = await accepted("fr");
  await rate(nadia.id, "percent", 1000);
  const [gone, next] = [await book(nadia.id), await book(nadia.id, { price: 3150 })];
  await over(gone);
  await pay(nadia.id);
  await cancelBooking(gone.id, admin);
  await over(next);
  await sent();
  await pay(nadia.id);
  const [mail] = await sent();
  assert.equal(mail.subject, "Paiement envoyé : 180 DH");

  await cancelBooking(next.id, admin); // 300 to give back, then a stay that earns exactly 300
  await over(await book(nadia.id, { price: 3150 }));
  assert.equal(plain((await pay(nadia.id)).ok), "0 DH marqués comme payés.");
  assert.deepEqual(await sent(), []);
});

test("compte suspendu : ce qui lui est dû est payé et annoncé, sans lien vers un espace fermé", async () => {
  const nadia = await accepted("fr");
  await rate(nadia.id, "percent", 1000);
  await over(await book(nadia.id));
  await owner.decideAffiliate(nadia.id, "suspended");
  await sent();
  await pay(nadia.id);
  const [mail] = await sent();
  assert.ok(mail.text.includes("Montant versé : 120 DH") && !`${mail.text}${mail.html}`.includes("/affilie"));
});

test("corriger un paiement ou une réservation déjà terminée n’écrit à personne", async () => {
  await asOwner();
  await over(await book(null));
  const { lastInsertRowid } = await run("INSERT INTO commission_payments (user_id, paid_on, method, amount, created_at) VALUES (?, '2026-01-15', 'cash', 5000, '2026-01-15')", people.omar);
  assert.ok((await owner.editPayment(lastInsertRowid, null, form({ paid_on: "2026-01-16", method: "transfer", reference: "X" }))).ok);
  const stay = await get("SELECT id, check_in, check_out FROM bookings");
  assert.ok((await owner.changeStay(stay.id, null, form({ from: stay.check_in, to: stay.check_out, price: "2000" }))).ok);
  await owner.markPaid(stay.id, true);
  await owner.cancel(stay.id, null, form({ by: "client" }));
  assert.deepEqual(await sent(), []);
});

/* ---------- languages, people, failures ---------- */

test("chacun dans sa langue, avec les adresses de cette langue", async () => {
  const expected = {
    en: ["Your affiliate account is open", "New booking", "Commission: 120 DH (10% on 1,200 DH)", "Commission paid: 120 DH", "Means: Bank transfer", "/en/affilie"],
    es: ["Tu cuenta de afiliado está abierta", "Nueva reserva", "Comisión: 120 DH (10 % sobre 1200 DH)", "Comisión pagada: 120 DH", "Medio: Transferencia bancaria", "/es/affilie"],
    ar: ["حسابك كشريك مفتوح", "حجز جديد", "العمولة: ", "تم دفع العمولة: ", "الطريقة: تحويل بنكي\nالمرجع: VIR-118", "/ar/affilie"],
  };
  const { mailReferrer } = await import("../lib/server/mail.js");
  for (const [lang, [open, booking, commission, paid, means, space]] of Object.entries(expected)) {
    const person = await accepted(lang);
    await rate(person.id, "percent", 1000);
    const b = await book(person.id);
    await mailReferrer(b);
    await over(b);
    await pay(person.id);
    const mails = await sent();
    assert.equal(mails.length, 3, lang);
    const text = mails.map((m) => `${m.subject}\n${m.text}`).join("\n");
    for (const part of [open, booking, commission, paid, means, `${site}${space}`]) assert.ok(text.includes(part), `${lang} : ${part}\n${text}`);
    assert.doesNotMatch(text, /undefined|null|NaN|\{\w+\}|\[object/, lang);
    assert.ok(!text.includes("Bonjour"), lang);
  }
});

test("un commercial est prévenu en français de ses réservations et de ses paiements", async () => {
  const { mailReferrer } = await import("../lib/server/mail.js");
  await asOwner();
  await rate(people.carim, "percent", 1000);
  const b = await book(people.carim);
  await mailReferrer(b);
  await over(b);
  await pay(people.carim);
  const mails = await sent();
  assert.deepEqual(mails.map((m) => m.to), ["carim@test.local", "carim@test.local"]);
  assert.ok(mails[0].text.includes(`${site}/gestion/reservations/${b.id}`) && mails[1].text.includes(`${site}/gestion/commissions`), mails[0].text);
});

test("sans adresse, sans envoi configuré ou serveur en panne : le site continue comme avant", async () => {
  await run("UPDATE users SET email = NULL WHERE id = ?", people.omar);
  await asOwner();
  await rate(people.omar, "percent", 1000);
  await over(await book(people.omar));
  assert.equal(plain((await pay(people.omar)).ok), "120 DH marqués comme payés.");
  await run("UPDATE users SET email = 'omar@test.local' WHERE id = ?", people.omar);

  delete process.env.SMTP_URL;
  await over(await book(people.omar));
  assert.equal(plain((await pay(people.omar)).ok), "120 DH marqués comme payés.");
  assert.deepEqual(await sent(), []);

  process.env.SMTP_URL = "smtp://127.0.0.1:1"; // nobody listens there
  const { error } = console;
  const said = [];
  console.error = (...args) => said.push(args.join(" "));
  try {
    await over(await book(people.omar));
    assert.match(plain((await pay(people.omar)).ok), /^120 DH marqués comme payés/);
    assert.deepEqual(await sent(), []);
  } finally {
    console.error = error;
  }
  assert.equal(said.length, 1);
  assert.deepEqual(await get("SELECT tries, sent_at, next_try_at IS NOT NULL AS waiting FROM mails WHERE event LIKE 'affilies/commission-payee%'"), { tries: 1, sent_at: null, waiting: 1 }, "il repartira plus tard");
  assert.ok(said[0].startsWith("E-mail:") && !said[0].includes("omar@test.local"));
});

test("un nom d’appartement ou une référence sur deux lignes n’ajoute pas d’en-tête", async () => {
  const { mailPayment, mailReferrer } = await import("../lib/server/mail.js");
  await asOwner();
  const b = await book(people.omar);
  await mailReferrer({ ...b, apartment: "Test\r\nBcc: pirate@test.local" });
  const { lastInsertRowid } = await run("INSERT INTO commission_payments (user_id, paid_on, method, reference, amount, created_at) VALUES (?, '2026-01-15', 'cash', ?, 5000, '2026-01-15')", people.omar, "X\r\nBcc: pirate@test.local");
  await mailPayment(lastInsertRowid);
  assert.deepEqual((await sent()).map((m) => m.to), ["omar@test.local", "omar@test.local"]);
});
