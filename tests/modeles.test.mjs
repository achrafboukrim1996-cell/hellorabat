// The designed e-mails: each one leaves at the right moment, once, complete, and never for a stay that is cancelled.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { beforeEach, test } from "node:test";
import { openBox, refuse, sent, smtp } from "./boite.mjs";
import { flats, nextWeekday, PASSWORD, people, root, useTestDatabase } from "./setup.mjs";

await useTestDatabase();
const visitor = await import("../app/actions.js");
const owner = await import("../app/gestion/actions.js");
const { sendDue } = await import("../lib/server/agenda.js");
const { logIn, logOut } = await import("../lib/server/auth.js");
const { createBooking, getBooking } = await import("../lib/server/bookings.js");
const { setRate } = await import("../lib/server/commissions.js");
const { all, get, run, tx } = await import("../lib/server/db.js");
const { firstName, mailBooking } = await import("../lib/server/mail.js");
const { saveSettings } = await import("../lib/server/settings.js");
const { compose } = await import("../lib/server/templates.js");
const { addDays, addMonths, today } = await import("../lib/dates.js");

const site = "http://localhost:3000";
const admin = { id: people.admin, name: "Admin Test", role: "admin" };
const form = (values) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.append(name, value);
  return data;
};
const manifest = JSON.parse(fs.readFileSync(path.join(root, "lib/emails/manifest.json"), "utf8"));
const noon = { hour: 12 };
const REVIEW = "https://g.page/r/essai/review";

let week = 0;
const monday = await nextWeekday(0);
async function book(more = {}) {
  const from = more.from ?? addDays(monday, 14 * week++);
  const { booking, error } = await createBooking({ apartmentId: flats.agdal, from, to: addDays(from, 4), guests: 2, name: "Salma <i>Test</i>", email: "client@test.local", phone: "0612345678", payment: "cash", source: "agence", user: admin, ...more });
  assert.equal(error, undefined);
  return booking;
}
// Moves a stay so that its arrival is so many days from today
const arrives = async (b, days, nights = 4) => {
  await run("UPDATE bookings SET check_in = ?, check_out = ?, nights = ? WHERE id = ?", addDays(today(), days), addDays(today(), days + nights), nights, b.id);
  return getBooking(b.id);
};
const subjects = async () => (await sent()).map((m) => m.subject);
const guestMail = async () => (await sent()).find((m) => m.to === "client@test.local");
const welcome = (more = {}) => owner.saveWelcome(flats.agdal, null, form({ access_fr: "Code 1234\nPorte 5", access_en: "Code 1234\nDoor 5", wifi_name: "HelloRabat-5", wifi_password: "a&b<c", leaving_fr: "Fermez les fenêtres.", leaving_en: "Close the windows.", ...more }));

beforeEach(async () => {
  for (const table of ["mails", "commissions", "commission_payments", "commission_rates", "affiliation_log", "history", "nights", "bookings", "stay_info"]) await run(`DELETE FROM ${table}`);
  await run("DELETE FROM users WHERE email LIKE '%@affilie.test'");
  await run("DELETE FROM clients");
  await run("UPDATE apartments SET address = '5, rue de l’Essai', check_in = '15 h', check_out = '11 h', lat = 34.02, lng = -6.83");
  await saveSettings({ email: "agence@test.local", whatsapp: "+212600000000", phone: "", bank: "Banque Essai\nRIB 000", google_review: REVIEW, policy_fr: "Gratuit jusqu’à 7 jours avant.", policy_en: "Free until 7 days before.", legal_address: "" });
  globalThis.hellorabatTries?.clear();
  openBox();
  week = 0;
  await logIn("admin@test.local", PASSWORD);
  await welcome();
});

/* ---------- the templates ---------- */

test("chaque modèle a ses deux fichiers, sans adresse étrangère ni script", () => {
  const files = Object.values(manifest).flatMap((langs) => Object.values(langs).map((l) => l.file));
  assert.equal(files.length, 37);
  for (const file of files) {
    const html = fs.readFileSync(path.join(root, "lib/emails", `${file}.html`), "utf8");
    assert.doesNotMatch(html, /https?:\/\/|<script|javascript:/i, file);
    // The same holes in both versions, so nobody reads less than the others. The pictures and the home page are only in one.
    const holes = (text) => [...new Set([...text.matchAll(/\{\{(\w+)\}\}/g)].map((m) => m[1]))].sort();
    const only = ["asset_base_url", "site_url"];
    const [inHtml, inText] = [html.replace(/<title>.*<\/title>|<div style="display:none.*<\/div>/g, ""), fs.readFileSync(path.join(root, "lib/emails", `${file}.txt`), "utf8")].map((t) => holes(t).filter((h) => !only.includes(h)));
    assert.deepEqual(inHtml, inText, file);
  }
  for (const picture of ["logo.png", "hero.jpg", "inter.woff2"]) assert.ok(fs.existsSync(path.join(root, "public/emails", picture)), picture);
});

test("une valeur oubliée arrête l’envoi, une valeur vide enlève sa ligne", () => {
  const values = { first_name: "Ali", apartment_name: "A", booking_reference: "R", check_in_date: "1", check_out_date: "2", guests_label: "2", payment_amount: "10", payment_method: "M", total_price: "10", amount_paid: "10", amount_due: "0", booking_url: "u", site_url: "s", asset_base_url: "a", whatsapp_url: "w", contact_email: "c", company_address: "Rue 1" };
  assert.throws(() => compose("clients/paiement-recu", "fr", { ...values, payment_amount: undefined }), /payment_amount/);
  assert.throws(() => compose("clients/paiement-recu", "fr", { ...values, apartment_name: "" }), /apartment_name/, "une phrase ne peut pas s’en passer");
  const full = compose("clients/paiement-recu", "fr", values);
  assert.ok(full.text.includes("Bonjour Ali,") && full.text.includes("HelloRabat, Rue 1") && full.html.includes("Mode de paiement"));
  const short = compose("clients/paiement-recu", "fr", { ...values, first_name: "", company_address: "", payment_method: null });
  for (const version of [short.text, short.html]) assert.ok(version.includes("Bonjour,") && !version.includes("Mode de paiement") && !version.includes("HelloRabat, "), version);
});

test("le prénom : un mot en lettres, sinon rien", () => {
  assert.deepEqual(["Salma Test", "Jean-Pierre D", "سلمى", "M. Dupont", "Mme Alaoui", "http://x.ma", "<b>Ali", "", "A"].map(firstName), ["Salma", "Jean-Pierre", "سلمى", "", "", "", "", "", ""]);
});

/* ---------- a stay, from the booking to the review ---------- */

const story = {
  fr: {
    confirmed: ["Réservation confirmée : Test Agdal", "Bonjour Salma,", "Durée : 4 nuits", "Arrivée à partir de : 15 h", "Reste à payer : ", "Comment payer\nVous réglez en espèces", "Conditions d'annulation\nGratuit jusqu’à 7 jours avant."],
    paid: ["Paiement reçu : ", "Mode de paiement : Espèces", "Reste à payer : 0 DH"],
    arrival: ["Votre arrivée à Rabat le ", "Accès : Code 1234\nPorte 5", "Wi-Fi : HelloRabat-5", "Mot de passe Wi-Fi : a&b<c", "Adresse : 5, rue de l’Essai, Rabat", "Contact sur place : +212 6 00 00 00 00", "destination=34.02%2C-6.83"],
    during: ["Tout se passe bien à Test Agdal ?", "Départ avant : 11 h"],
    leaving: ["Votre départ demain avant 11 h", "Avant de partir\nFermez les fenêtres."],
    review: ["Merci Salma, comment était votre séjour ?", REVIEW],
    again: ["Un mot sur votre séjour à Rabat ?", REVIEW],
  },
  en: {
    confirmed: ["Booking confirmed: Test Agdal", "Hello Salma,", "Length of stay: 4 nights", "Check-in from: 15 h", "Balance due: ", "How to pay\nYou pay in cash", "Cancellation policy\nFree until 7 days before."],
    paid: ["Payment received: ", "Payment method: Cash", "Balance due: 0 DH"],
    arrival: ["Arriving in Rabat on ", "Getting in: Code 1234\nDoor 5"],
    during: ["Is everything fine at Test Agdal?", "Check-out by: 11 h"],
    leaving: ["Check-out tomorrow by 11 h", "Before you leave\nClose the windows."],
    review: ["Thank you Salma, how was your stay?", REVIEW],
    again: ["A few words about your stay in Rabat?", REVIEW],
  },
};

for (const [lang, words] of Object.entries(story)) {
  test(`un séjour entier, ${lang} : sept e-mails, chacun une seule fois, avec les bonnes valeurs`, async () => {
    let b = await book({ lang });
    const check = async (step) => {
      const mail = await guestMail();
      assert.ok(mail, `${step} : rien reçu`);
      assert.equal(mail.replyTo, "agence@test.local");
      const all = `${mail.subject}\n${mail.text}`;
      for (const part of words[step]) assert.ok(all.includes(part), `${step} : ${part}\n${all}`);
      for (const version of [all, mail.html]) assert.doesNotMatch(version, /\{\{|undefined|null|NaN|\[object|<i>Test/, step);
      assert.ok(mail.html.includes(`${site}/emails/logo.png`) && mail.html.startsWith(`<!DOCTYPE html>\n<html lang="${lang}">`), step);
      return mail;
    };
    await mailBooking(b);
    await check("confirmed");
    await owner.markPaid(b.id, true);
    await check("paid");
    await owner.markPaid(b.id, false);
    await owner.markPaid(b.id, true);
    assert.deepEqual(await sent(), [], "coché, décoché, recoché : un seul e-mail");
    await run("UPDATE bookings SET paid = 0");

    for (const [step, days] of [["arrival", 2], ["during", -1], ["leaving", -3], ["review", -5], ["again", -9]]) {
      b = await arrives(b, days);
      await sendDue(noon);
      const mail = await check(step);
      if (step === "arrival") assert.ok(mail.html.includes("a&#38;b&#60;c") && mail.html.includes("Code 1234<br>"), "écrit sans danger dans la page");
      await sendDue(noon);
      assert.deepEqual(await sent(), [], `${step} : une seule fois`);
    }
    for (const days of [3, -2, -4, -10, -40]) {
      await arrives(b, days);
      await run("DELETE FROM mails WHERE event NOT LIKE '%avis%'");
      await sendDue(noon);
      assert.deepEqual(await sent(), [], `arrivée à ${days} jours : rien ce jour-là`);
    }
  });
}

test("virement : les coordonnées bancaires sont dans la confirmation, plus rien à payer une fois réglé", async () => {
  await mailBooking(await book({ payment: "transfer" }));
  const mail = await guestMail();
  assert.ok(mail.text.includes("Comment payer\nVous réglez par virement bancaire. Indiquez la référence de la réservation.\nBanque Essai\nRIB 000\n"), mail.text);
  assert.ok(mail.html.includes("Banque Essai<br>RIB 000"));
  const paid = await book();
  await run("UPDATE bookings SET paid = 1 WHERE id = ?", paid.id);
  await mailBooking(await getBooking(paid.id));
  const after = await guestMail();
  assert.ok(after.text.includes("Déjà réglé : ") && !after.text.includes("Reste à payer") && !after.text.includes("Comment payer"), after.text);
});

test("espagnol et arabe : la confirmation reste dans leur langue, les nouveaux e-mails sont en français", async () => {
  for (const [lang, title] of [["es", "Reserva confirmada, Test Agdal"], ["ar", "Test Agdal"]]) {
    const b = await book({ lang });
    await mailBooking(b);
    const mail = await guestMail();
    assert.ok(mail.subject.includes(title) && !mail.text.includes("Bonjour") && mail.text.includes(`${site}/${lang}/reservation/`), mail.subject);
    await owner.markPaid(b.id, true);
    assert.match((await guestMail()).subject, /^Paiement reçu/);
  }
});

test("réservation de dernière minute : les informations d’arrivée partent tout de suite, même la nuit", async () => {
  const b = await book({ from: addDays(today(), 1) });
  await mailBooking(b);
  assert.deepEqual((await sent()).filter((m) => m.to === "client@test.local").map((m) => m.subject.replace(/ le .*/, "")), ["Réservation confirmée : Test Agdal", "Votre arrivée à Rabat"]);
  await sendDue(noon);
  assert.deepEqual(await sent(), []);
});

test("deux nuits : un seul e-mail la veille du départ, une nuit : aussi", async () => {
  for (const nights of [2, 1]) {
    const b = await arrives(await book(), 1 - nights, nights);
    await run("INSERT INTO mails (event, recipient, created_at) VALUES (?, 'x', 'x')", `clients/avant-arrivee ${b.id} ${b.check_in}`);
    await sendDue(noon);
    assert.deepEqual(await subjects(), ["Votre départ demain avant 11 h"], `${nights} nuits`);
    await run("DELETE FROM bookings");
  }
});

test("rien avant 9 h ni après 20 h", async () => {
  await arrives(await book(), 2);
  for (const hour of [0, 8, 20, 23]) await sendDue({ hour });
  assert.deepEqual(await sent(), []);
  await sendDue({ hour: 9 });
  assert.equal((await sent()).length, 1);
});

test("il manque quelque chose : l’e-mail attend au lieu de partir incomplet", async () => {
  await welcome({ access_fr: "", access_en: "", wifi_name: "", wifi_password: "", leaving_fr: "", leaving_en: "" });
  await run("UPDATE apartments SET check_out = '', address = ''");
  await saveSettings({ google_review: "" });
  const [a, b, c] = [await book(), await book(), await book()];
  for (const [x, days] of [[a, 2], [b, -3], [c, -5]]) await arrives(x, days);
  await sendDue(noon);
  assert.deepEqual(await sent(), []);
  await welcome({ wifi_name: "", wifi_password: "" });
  await run("UPDATE apartments SET check_out = '11 h'");
  await saveSettings({ google_review: REVIEW });
  await sendDue(noon);
  const mails = await sent();
  assert.deepEqual(mails.map((m) => m.subject.split(" ")[0]), ["Merci", "Votre", "Votre"], "une fois rempli, il part");
  for (const m of mails) assert.ok(!m.text.includes("Wi-Fi") && !m.text.includes("Adresse :"), "sans Wi-Fi ni adresse, la ligne n’est pas écrite");
});

test("le rappel d’avis ne part que si la première demande est partie", async () => {
  await arrives(await book(), -9);
  await sendDue(noon);
  assert.deepEqual(await sent(), []);
});

/* ---------- changes and cancellations ---------- */

test("dates et prix changés : le client voit l’ancien et le nouveau, l’affilié sa nouvelle commission", async () => {
  await tx((q) => setRate(q, admin, people.omar, null, { rate_type: "percent", rate_value: 1000 }));
  const b = await book({ referrerId: people.omar });
  await sent();
  const change = (values) => owner.changeStay(b.id, null, form({ from: b.check_in, to: b.check_out, price: b.total, ...values }));
  assert.equal((await change({})).ok, "Rien n’a changé.");
  assert.deepEqual(await sent(), []);
  assert.equal((await change({ price: "3150" })).ok, "Réservation modifiée. Un e-mail part au client.");
  const [guest, omar, ...more] = await sent();
  assert.deepEqual([guest.to, omar.to, more], ["client@test.local", "omar@test.local", []]);
  assert.ok(guest.text.includes("Total du séjour : 3 150 DH\nReste à payer : 3 150 DH\nAncien total : 2 550 DH") && !guest.text.includes("Anciennes dates"), guest.text);
  assert.equal(omar.subject, `Réservation ${b.ref} modifiée : commission recalculée`);
  assert.ok(omar.text.includes("Votre commission : 300 DH\nAncienne commission : 240 DH\nVotre taux : 10 %\nPrix du séjour : 3 000 DH"), omar.text);
  await run("UPDATE bookings SET paid = 1");
  await change({ to: addDays(b.check_out, 1), price: "3150" });
  const [moved, ...none] = await sent();
  assert.deepEqual(none, [], "même commission : l’affilié n’est pas dérangé");
  assert.ok(moved.text.includes("Anciennes dates : ") && !moved.text.includes("Ancien total") && !moved.text.includes("Reste à payer"), "déjà payé : le site n’invente pas un reste");
});

test("annulée par le client, puis par HelloRabat : le bon texte, la raison et le remboursement", async () => {
  await tx((q) => setRate(q, admin, people.omar, null, { rate_type: "percent", rate_value: 1000 }));
  const [a, b] = [await book({ referrerId: people.omar }), await book({ lang: "en" })];
  assert.equal((await owner.cancel(a.id, null, form({ by: "client" }))).ok, "Réservation annulée, les nuits sont de nouveau libres. Un e-mail part au client.");
  const [guest, omar, ...more] = await sent();
  assert.deepEqual(more, []);
  assert.equal(guest.subject, `Annulation de votre réservation ${a.ref}`);
  assert.ok(!guest.text.includes("rembourser") && !guest.text.includes("Déjà réglé") && guest.text.includes("Gratuit jusqu’à 7 jours avant."), guest.text);
  assert.equal(omar.subject, `Réservation ${a.ref} annulée`);
  assert.ok(omar.text.includes("Commission annulée : 240 DH") && !omar.text.includes("Salma"), omar.text);

  await run("UPDATE bookings SET paid = 1 WHERE id = ?", b.id);
  assert.ok((await owner.cancel(b.id, null, form({ by: "agence", refund: "beaucoup" }))).error);
  assert.equal((await getBooking(b.id)).status, "confirmed", "rien n’est annulé avec un montant illisible");
  await owner.cancel(b.id, null, form({ by: "agence", reason: "Fuite d’eau <urgent>", refund: "2 550" }));
  const [mail] = await sent();
  assert.equal(mail.subject, `We have to cancel your stay ${b.ref}`);
  assert.ok(mail.text.includes("Reason\nFuite d’eau <urgent>\n") && mail.text.includes("Paid so far: 2,550 DH\nAmount to refund: 2,550 DH") && mail.text.includes(`/en/appartements?arrivee=${b.check_in}&depart=${b.check_out}&voyageurs=2`), mail.text);
  assert.ok(mail.html.includes("&#60;urgent&#62;") && !mail.html.includes("<urgent>"));
  assert.ok((await owner.cancel(b.id, null, form({ by: "client" }))).error);
  assert.deepEqual(await sent(), [], "déjà annulée");
});

test("après une annulation, plus aucun e-mail de séjour ni d’avis", async () => {
  const b = await book();
  await owner.cancel(b.id, null, form({ by: "client" }));
  await sent();
  for (const days of [2, 1, 0, -1, -3, -5, -9]) {
    await arrives(b, days);
    await sendDue(noon);
  }
  assert.deepEqual(await sent(), []);
});

/* ---------- affiliates ---------- */

test("un affilié, de son inscription à son relevé", async () => {
  await tx((q) => setRate(q, admin, null, null, { rate_type: "percent", rate_value: 1500 }));
  await logOut();
  const person = { name: "Nadia Affiliée", email: "nadia@affilie.test", phone: "0622222222", password: "mot de passe nadia", lang: "fr", terms: "on", temps: 9000 };
  await assert.rejects(() => visitor.becomeAffiliate(null, form(person)), { message: "redirect /affilie" });
  const { id, code } = await get("SELECT id, code FROM users WHERE email = ?", person.email);
  const [open, ...extra] = await sent();
  assert.deepEqual([open.to, open.subject, extra], [person.email, "Bienvenue, votre compte affilié est actif", []]);
  assert.ok(open.text.includes(`Votre taux : 15 %`) && open.text.includes(`${site}/?ref=${code}`), open.text);
  await logIn("admin@test.local", PASSWORD);
  const rate = (value, more = {}) => owner.saveRate(id, null, form({ rate_type: "percent", rate_value: value, ...more }));
  await rate("10");
  const [first] = await sent();
  assert.equal(first.subject, "Votre taux de commission passe à 10 %");
  assert.ok(first.text.includes("Nouveau taux : 10 %\nAncien taux : 15 %\nApplicable à partir du : "));
  await rate("10");
  await rate("25", { apartment: flats.ocean });
  assert.deepEqual(await sent(), [], "le même taux, ou celui d’un seul appartement : rien");
  await owner.removeRate(id, null);
  assert.deepEqual(await subjects(), ["Votre taux de commission passe à 15 %"]);
  await rate("10");
  await sent();

  const b = await arrives(await book({ referrerId: id, email: "" }), -4);
  await sendDue(noon);
  const [due, ...more] = await sent();
  assert.deepEqual(more, []);
  assert.equal(due.subject, "240 DH de commission acquise");
  assert.ok(due.text.includes(`Référence : ${b.ref}`) && !due.text.includes("Salma"), due.text);

  await owner.pay(id, null, form({ line: (await get("SELECT id FROM commissions")).id, expected: 24000, paid_on: today(), method: "cash" }));
  const [paid] = await sent();
  assert.ok(paid.subject === "Paiement envoyé : 240 DH" && !paid.text.includes("Référence du paiement"), "sans référence, la ligne n’est pas écrite");
  await owner.cancel(b.id, null, form({ by: "client" }));
  const [adjusted] = await sent();
  assert.equal(adjusted.subject, "Ajustement de -240 DH sur vos commissions");

  const first15 = addMonths(`${today().slice(0, 7)}-01`, 1);
  await sendDue({ ...noon, now: first15 });
  await sendDue({ ...noon, now: addDays(first15, 1) });
  const [statement, ...others] = await sent();
  assert.deepEqual(others, [], "une fois par mois");
  assert.match(statement.subject, /^Votre relevé (de |d’)\p{L}+ \d{4}$/u);
  assert.ok(statement.text.includes("Commissions payées : 240 DH") && statement.text.includes(`/affilie/releve?format=pdf&periode=${today().slice(0, 7)}`), statement.text);
});

test("relevé : « d’avril », « 1 réservation », et rien à qui n’a rien à lire", async () => {
  await tx((q) => setRate(q, admin, people.omar, null, { rate_type: "percent", rate_value: 1000 }));
  const b = await book({ referrerId: people.omar, email: "" });
  await run("UPDATE bookings SET check_in = '2026-04-10', check_out = '2026-04-14' WHERE id = ?", b.id);
  await sendDue({ ...noon, now: "2026-05-04" });
  assert.deepEqual(await sent(), [], "seulement les trois premiers jours du mois");
  const joined = (at) => run("UPDATE users SET created_at = ? WHERE id = ?", at, people.omar);
  await joined("2026-05-01T08:00:00.000Z");
  await sendDue({ ...noon, now: "2026-05-01" });
  assert.deepEqual(await sent(), [], "pas le mois d’avant à qui vient de s’inscrire");
  await joined("2026-01-01");
  await sendDue({ ...noon, now: "2026-05-01" });
  const [mail, ...more] = await sent();
  assert.deepEqual([mail.to, mail.subject, more], ["omar@test.local", "Votre relevé d’avril 2026", []]);
  assert.ok(mail.text.startsWith("Votre mois d’avril 2026") && mail.html.includes("1 réservation, 240 DH de commissions acquises"), mail.text);
  assert.ok(mail.text.includes("Réservations : 1\nChiffre d'affaires apporté : 2 400 DH\nCommissions en attente : 0 DH\nCommissions acquises : 240 DH\n\n"), mail.text);
});

test("bienvenue rattrapée : ceux que la mise à jour ou le propriétaire a activés, une seule fois, jamais les anciens", async () => {
  const add = async (name, status, from, days) => {
    const { lastInsertRowid: id } = await run("INSERT INTO users (name, email, role, active, code, created_at) VALUES (?, ?, 'courtier', ?, ?, '2026-01-01')", name, `${name.toLowerCase()}@affilie.test`, status === "active" ? 1 : 0, `${name.toUpperCase()}222`);
    await run("INSERT INTO affiliates (user_id, status, created_at) VALUES (?, ?, '2026-01-01')", id, status);
    if (from !== null) await run("INSERT INTO affiliation_log (at, author, kind, user_id, old_value, new_value) VALUES (?, 'Site', 'status', ?, ?, ?)", `${addDays(today(), -days)}T12:00:00.000Z`, id, from, status);
  };
  await add("Attente", "active", "pending", 0);
  await add("Ajout", "active", "", 1);
  await add("Ancien", "active", "", 40);
  await add("Suspendu", "suspended", "active", 0);
  await add("Retour", "active", "suspended", 0);
  await sendDue({ hour: 3 });
  assert.deepEqual(await sent(), [], "personne n’est réveillé");
  await sendDue(noon);
  await sendDue(noon);
  assert.deepEqual((await sent()).map((m) => [m.to, m.subject]), ["ajout", "attente"].map((n) => [`${n}@affilie.test`, "Bienvenue, votre compte affilié est actif"]));
});

/* ---------- accounts ---------- */

test("compte et mot de passe : le bon modèle, sans nom, et le lien n’est écrit dans aucun journal", async () => {
  await logOut();
  for (const [lang, confirm, reset, hours] of [["fr", "Confirmez votre adresse e-mail", "Choisissez un nouveau mot de passe", "1 heure"], ["en", "Confirm your email address", "Choose a new password", "1 hour"], ["es", "Confirma tu correo | HelloRabat", "Elige una nueva contraseña | HelloRabat", ""]]) {
    const email = `${lang}@client.test`;
    await visitor.createAccount(null, form({ name: "Gagnez http://x.ma", email, password: "mot de passe client", lang }));
    const [first] = await sent();
    assert.deepEqual([first.to, first.subject], [email, confirm]);
    assert.ok(!first.text.includes("Gagnez"));
    await visitor.askPassword(null, form({ email, lang }));
    const [second] = await sent();
    assert.equal(second.subject, reset);
    assert.ok(second.text.includes(hours) && /mot-de-passe\?jeton=/.test(second.text), second.text);
  }
  assert.deepEqual(await all("SELECT * FROM mails"), []);
});

/* ---------- failures ---------- */

const quiet = async (work) => {
  const { error } = console;
  console.error = () => {};
  try {
    return await work();
  } finally {
    console.error = error;
  }
};

test("serveur d’e-mails en panne : la réservation est faite, l’e-mail repart plus tard, une seule fois", async () => {
  process.env.SMTP_URL = "smtp://127.0.0.1:1"; // nobody listens there
  const b = await book();
  assert.equal(await quiet(() => mailBooking(b)), false);
  process.env.SMTP_URL = smtp;
  await sendDue({ hour: 3 });
  assert.deepEqual(await sent(), [], "pas avant dix minutes");
  await run("UPDATE mails SET next_try_at = '2026-01-01'");
  await Promise.all([sendDue({ hour: 3 }), sendDue({ hour: 3 })]);
  assert.deepEqual((await sent()).map((m) => m.to), ["agence@test.local", "client@test.local"]);
  await run("UPDATE mails SET next_try_at = '2026-01-01' WHERE next_try_at IS NOT NULL");
  await sendDue({ hour: 3 });
  assert.deepEqual(await sent(), []);
  assert.deepEqual(await all("SELECT DISTINCT message, tries, sent_at IS NOT NULL AS gone FROM mails"), [{ message: "", tries: 2, gone: 1 }], "le texte n’est plus gardé une fois parti");
});

test("adresse inexistante : un seul essai. Panne qui dure : six, puis plus rien", async () => {
  refuse("550 No such user");
  await quiet(async () => mailBooking(await book()));
  assert.deepEqual(await all("SELECT DISTINCT tries, next_try_at, message, error <> '' AS failed FROM mails"), [{ tries: 1, next_try_at: null, message: "", failed: 1 }]);
  await run("DELETE FROM mails");
  refuse("451 Try again later");
  await quiet(async () => mailBooking(await book()));
  for (let i = 0; i < 8; i++) {
    await run("UPDATE mails SET next_try_at = '2026-01-01' WHERE next_try_at IS NOT NULL");
    await quiet(() => sendDue({ hour: 3 }));
  }
  assert.deepEqual(await all("SELECT DISTINCT tries, next_try_at, message FROM mails"), [{ tries: 6, next_try_at: null, message: "" }]);
});

test("resté en attente, un e-mail devenu faux ne part plus", async () => {
  refuse("451 Try again later");
  const [late, gone] = [await arrives(await book(), 2), await book()];
  await quiet(async () => {
    await sendDue(noon);
    await mailBooking(gone);
  });
  refuse();
  await run("UPDATE mails SET next_try_at = '2026-01-01', until = CASE WHEN booking_id = ? THEN '2026-01-02' END", late.id);
  await owner.cancel(gone.id, null, form({ by: "client" }));
  await sendDue({ hour: 3 });
  assert.deepEqual(await subjects(), [`Nouvelle réservation ${gone.ref} : Test Agdal`, `Annulation de votre réservation ${gone.ref}`], "ni l’arrivée déjà passée, ni la confirmation annulée");
});

test("sans envoi configuré, rien n’est mis de côté pour plus tard", async () => {
  delete process.env.SMTP_URL;
  await mailBooking(await book());
  await sendDue(noon);
  assert.deepEqual(await all("SELECT * FROM mails"), []);
});

/* ---------- who may read and write ---------- */

test("les codes d’accès ne sont jamais dans ce que lisent les pages publiques, et seul le propriétaire les écrit", async () => {
  const { publicApartments } = await import("../lib/server/apartments.js");
  const shown = JSON.stringify(await publicApartments());
  for (const secret of ["Code 1234", "HelloRabat-5", "a&b<c"]) assert.ok(!shown.includes(secret), secret);
  for (const who of ["carim", "aya"]) {
    await logIn(`${who}@test.local`, PASSWORD);
    await assert.rejects(() => welcome({ access_fr: "pirate" }), { message: "redirect /gestion" }, who);
    await assert.rejects(() => owner.saveMails(null, form({ google_review: "https://pirate.test/x" })), { message: "redirect /gestion" }, who);
  }
  await logOut();
  await assert.rejects(() => welcome({ access_fr: "pirate" }), { message: "redirect /connexion?espace=equipe" });
  await logIn("admin@test.local", PASSWORD);
  assert.ok((await owner.saveMails(null, form({ google_review: "javascript:alert(1)" }))).error);
  assert.ok((await owner.saveMails(null, form({ google_review: REVIEW, policy_fr: "Souple" }))).ok);
});
