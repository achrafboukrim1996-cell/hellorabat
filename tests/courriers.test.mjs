// The e-mails about affiliation: who gets them, in which language, and what they never say.
import assert from "node:assert/strict";
import net from "node:net";
import { after, beforeEach, test } from "node:test";
import { flats, nextWeekday, PASSWORD, people, useTestDatabase } from "./setup.mjs";

await useTestDatabase();
const visitor = await import("../app/actions.js");
const owner = await import("../app/gestion/actions.js");
const { confirmEmail } = await import("../lib/server/accounts.js");
const { joinAffiliates } = await import("../lib/server/affiliates.js");
const { logIn, logOut } = await import("../lib/server/auth.js");
const { cancelBooking, changeBooking, createBooking } = await import("../lib/server/bookings.js");
const { commissionLines, payCommissions, setRate, sumOf } = await import("../lib/server/commissions.js");
const { addDays, today } = await import("../lib/dates.js");
const { get, run, tx } = await import("../lib/server/db.js");
const { saveSettings } = await import("../lib/server/settings.js");

/* ---------- a mailbox on this computer ---------- */

let box = [];
const unquote = (s) => Buffer.from(s.replace(/=\r\n/g, "").replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))), "latin1").toString("utf8");
const plain = (s) => s.replace(/[\u00a0\u202f]/g, " ");
const words = (s) => s.replace(/\r\n\s+/g, " ").replace(/\?=\s+=\?/g, "?==?").replace(/=\?utf-8\?([bq])\?(.*?)\?=/gi, (_, kind, v) => (/b/i.test(kind) ? Buffer.from(v, "base64").toString("utf8") : unquote(v.replace(/_/g, " "))));
function read(to, raw) {
  const [head, ...rest] = raw.split("\r\n\r\n");
  const body = rest.join("\r\n\r\n");
  return { to, replyTo: /^Reply-To: (.*)$/im.exec(head)?.[1], subject: plain(words(/\r\nSubject: ([\s\S]*?)(?=\r\n\S|$)/i.exec(head)[1])), text: plain(/encoding: base64/i.test(head) ? Buffer.from(body, "base64").toString("utf8") : unquote(body)).replace(/\r\n/g, "\n").trim() };
}
const server = net.createServer((socket) => {
  let [waiting, to, inside] = ["", [], false];
  socket.on("error", () => {}).write("220 test\r\n");
  socket.on("data", (data) => {
    waiting += data.toString("utf8");
    for (;;) {
      const end = waiting.indexOf(inside ? "\r\n.\r\n" : "\r\n");
      if (end < 0) return;
      const part = waiting.slice(0, end);
      waiting = waiting.slice(end + (inside ? 5 : 2));
      if (inside) box.push(read(to.join(), part));
      else if (/^RCPT/i.test(part)) to.push(/<(.*?)>/.exec(part)[1]);
      if (inside) [to, inside] = [[], false];
      else inside = /^DATA/i.test(part);
      if (/^QUIT/i.test(part)) return socket.end("221 bye\r\n");
      socket.write(inside ? "354 go\r\n" : "250 ok\r\n");
    }
  });
});
await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
after(() => server.close());
const smtp = `smtp://127.0.0.1:${server.address().port}`;

// What the site does once it has answered
let jobs = [];
globalThis.testAfter = (work) => jobs.push(work());
async function sent() {
  await Promise.all(jobs.splice(0));
  return box.splice(0).sort((a, b) => a.to.localeCompare(b.to));
}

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
  for (const table of ["commissions", "commission_payments", "commission_rates", "affiliation_log", "history", "nights", "bookings"]) await run(`DELETE FROM ${table}`);
  await run("DELETE FROM users WHERE email LIKE '%@affilie.test'");
  Object.assign(process.env, { SMTP_URL: smtp, MAIL_FROM: "HelloRabat <site@test.local>" });
  await saveSettings({ email: "agence@test.local" });
  await logOut();
  globalThis.hellorabatTries?.clear();
  week = 0;
  jobs = [];
  box = [];
});

/* ---------- account accepted ---------- */

test("compte validé : un e-mail avec le lien et l’espace, sans nom ni RIB", async () => {
  const nadia = await accepted("fr");
  const mails = await sent();
  assert.deepEqual(mails, [{
    to: nadia.email,
    replyTo: "agence@test.local",
    subject: "Votre compte affilié est ouvert | HelloRabat",
    text: `Bonjour,\n\nVotre compte affilié est ouvert. Vous pouvez partager votre lien :\n${site}/?ref=${nadia.code}\n\nUne réservation faite jusqu’à 30 jours après l’ouverture de ce lien vous est comptée.\n\nVotre espace :\n${site}/affilie\n\nHelloRabat`,
  }]);
});

test("refusé, suspendu, déjà actif, ou décidé par quelqu’un d’autre que le propriétaire : aucun e-mail", async () => {
  const [a, b] = [await ask("fr"), await ask("en")];
  await logIn("carim@test.local", PASSWORD);
  await assert.rejects(() => owner.decideAffiliate(a.id, "active"), { message: "redirect /gestion" });
  await asOwner();
  await owner.decideAffiliate(a.id, "refused");
  assert.deepEqual(await sent(), []);
  await owner.decideAffiliate(b.id, "active");
  assert.equal((await sent()).length, 1);
  assert.ok((await owner.decideAffiliate(b.id, "active")).error, "un second clic");
  await owner.decideAffiliate(b.id, "suspended");
  assert.deepEqual(await sent(), []);
  await owner.decideAffiliate(b.id, "active");
  assert.equal((await sent()).length, 1, "réactivé : prévenu de nouveau");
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
  const mine = mails[2];
  assert.equal(mine.subject, `Nouvelle réservation ${ref} : Test Agdal | HelloRabat`);
  assert.match(mine.text, new RegExp(`^Bonjour,\n\nUne réservation vous est comptée :\nRéférence : ${ref}\nAppartement : Test Agdal\nArrivée : lundi .*\nDépart : mercredi .*\nCommission : 120 DH \\(10 % sur 1 200 DH\\)\n\nUne commission est due quand le séjour est terminé`));
  for (const secret of ["Client Discret", "client@test.local", "0612345678", "Lit bébé", access_key]) assert.ok(!mine.text.includes(secret), secret);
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
  assert.match(mails[1].text, /\nClient : Client De Nadia\nCommission : 200 DH\n/, "un montant fixe ne se compte pas sur le séjour");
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
  assert.match(mail.text, /Commission : 60 DH \(5 % sur 1 200 DH\)/);
  assert.ok(!mail.text.includes("Client Discret"));
  assert.equal((await owner.assignReferrer(b.id, null, form({ referrer: nadia.id }))).ok, "Enregistré.", "déjà à cette personne");
  assert.equal((await owner.assignReferrer(b.id, null, form({ referrer: "" }))).ok, "Enregistré.");
  assert.ok((await owner.assignReferrer(b.id, null, form({ referrer: 999 }))).error);
  assert.deepEqual(await sent(), []);
});

/* ---------- a payment ---------- */

test("commission payée : montant, date, mode, référence et détail, jamais le RIB ni le client", async () => {
  const nadia = await accepted("fr");
  await rate(nadia.id, "percent", 1000);
  await sent();
  const [a, b] = [await book(nadia.id), await book(nadia.id)];
  for (const x of [a, b]) await over(x);
  assert.equal(plain((await pay(nadia.id)).ok), "240 DH marqués comme payés. Un e-mail part à cette personne.");
  const [mail, ...more] = await sent();
  assert.deepEqual(more, []);
  assert.equal(mail.subject, "Commission payée : 240 DH | HelloRabat");
  assert.match(mail.text, /^Bonjour,\n\nUn paiement vient d’être enregistré pour vous :\nMontant : 240 DH\nDate : 15 janvier 2026\nMode : Virement\nRéférence : VIR-118\n\n/);
  for (const { ref } of [a, b]) assert.ok(mail.text.includes(`\nRéservation ${ref} : 120 DH`), ref);
  assert.ok(!mail.text.includes(RIB) && !mail.text.includes("Client Discret"));
  assert.ok((await pay(nadia.id)).error, "rien de plus à payer");
  assert.deepEqual(await sent(), [], "un second clic n’envoie rien");
});

test("paiement avec une retenue : elle est écrite et expliquée. Tout retenu : pas d’e-mail", async () => {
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
  assert.equal(mail.subject, "Commission payée : 180 DH | HelloRabat");
  assert.ok(mail.text.includes(`Réservation ${next.ref} : 300 DH`) && mail.text.includes(`Réservation ${gone.ref} : -120 DH (réservation annulée)`), mail.text);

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
  assert.ok(mail.text.includes("Montant : 120 DH") && !mail.text.includes("/affilie"));
});

test("changer un séjour, corriger un paiement ou annuler n’écrit à personne", async () => {
  await asOwner();
  const b = await book(people.omar);
  assert.ok((await changeBooking(b.id, { from: b.check_in, to: b.check_out, price: 2000 }, admin)).ok);
  await owner.cancel(b.id);
  await over(await book(people.omar));
  await payCommissions(people.omar, (await commissionLines(people.omar)).map((l) => l.id), admin, { paidOn: today(), method: "cash" });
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
  for (const m of mails) assert.ok(m.text.startsWith("Bonjour,") && m.text.includes(`${site}/gestion/commissions`));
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
