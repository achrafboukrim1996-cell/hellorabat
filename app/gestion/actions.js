"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { isDate } from "@/lib/dates";
import { getDict } from "@/lib/i18n";
import { blockNights, freeSlug, getApartment, saveStayInfo, stayInfo, syncIcal, unblock } from "@/lib/server/apartments";
import { emailOk } from "@/lib/server/accounts";
import { getAffiliate, keepAffiliate, newCode, phoneTaken, readBank, removeAffiliate, setAffiliateStatus, vouchFor } from "@/lib/server/affiliates";
import { can, log, logOnce, logOut, requireUser, roles } from "@/lib/server/auth";
import { cancelBooking, changeBooking, createBooking, getBooking, setPaid, setReferrer } from "@/lib/server/bookings";
import { allRates, correctPayment, payCommissions, setRate } from "@/lib/server/commissions";
import { dataDir, get, isDuplicate, nowIso, run, tx } from "@/lib/server/db";
import { removePhoto } from "@/lib/server/files";
import { canTellGuest, canWriteTo, mailBooking, mailCancelled, mailChanged, mailDecision, mailPaid, mailPayment, mailRate, mailReferrer, mailWelcome } from "@/lib/server/mail";
import { checkPassword, hashPassword, randomCode } from "@/lib/server/password";
import { fullNumber, phoneKey, saveSettings } from "@/lib/server/settings";
import { centimes, money, pickRate, rateText } from "@/lib/pricing";

// Every action here can be called from outside the forms, so each one checks who is asking and what it is given.
// They answer { ok } or { error } with a sentence to show.
const ok = (text) => ({ ok: text });
const fail = (text) => ({ error: text });
const answer = (error, text) => (error ? fail(error) : ok(text));
const refresh = () => revalidatePath("/", "layout");
const reader = (data) => (name, max = 200) => String(data.get(name) ?? "").trim().slice(0, max);

// A form that saves by itself says which fields were changed. The others stay as they are: another browser may have
// written there since this page was opened.
function changes(data) {
  const names = data.getAll("changed");
  return (name) => !names.length || names.includes(name);
}
const onlyChanged = (data, values) => Object.fromEntries(Object.entries(values).filter(([name]) => changes(data)(name)));

// "" gives null, anything that is not a whole number in range gives undefined
function whole(text, min = 0, max = 1_000_000) {
  if (text === "") return null;
  const n = Number(text.replace(/\s|dhs?|mad/gi, "") || NaN); // "1 200 DH" is fine too
  return Number.isInteger(n) && n >= min && n <= max ? n : undefined;
}

/* ---------- session ---------- */

export async function logout() {
  await logOut();
  redirect("/connexion");
}

export async function changePassword(_, data) {
  const user = await requireUser();
  const [current, next] = [String(data.get("current") ?? "").slice(0, 200), String(data.get("next") ?? "").slice(0, 200)];
  if (next.length < 10) return fail("Choisissez au moins 10 caractères.");
  const { password } = await get("SELECT password FROM users WHERE id = ?", user.id);
  if (!(await checkPassword(current, password))) return fail("Le mot de passe actuel n’est pas le bon.");
  await run("UPDATE users SET password = ? WHERE id = ?", await hashPassword(next), user.id);
  return ok("Mot de passe changé.");
}

/* ---------- apartments ---------- */

export async function createApartment(_, data) {
  const user = await requireUser("apartments");
  const field = reader(data);
  const [name, city] = [field("name", 80), field("city", 60)];
  const capacity = whole(field("capacity"), 1, 30);
  if (!name || !city) return fail("Le nom et la ville sont obligatoires.");
  if (!capacity) return fail("Indiquez le nombre de voyageurs, entre 1 et 30.");
  const slug = await freeSlug(name);
  const { last } = await get("SELECT MAX(position) AS last FROM apartments");
  const { lastInsertRowid } = await run(
    "INSERT INTO apartments (slug, name, city, district, capacity, ical_token, position, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    slug, name, city, field("district", 60), capacity, randomCode(32), (last ?? 0) + 1, nowIso(),
  );
  await log(user, `Appartement ${name} ajouté`);
  refresh();
  redirect(`/gestion/appartements/${lastInsertRowid}?onglet=photos`);
}

// Phones share short links: follow them, on Google addresses only, to the one that holds the position
async function readPlace(text) {
  let url = text;
  for (let i = 0; i < 4 && /^https:\/\/(maps\.app\.goo\.gl|goo\.gl|(www\.|maps\.)?google\.(com|[a-z]{2}|com?\.[a-z]{2}))\//.test(url); i++) {
    const found = findPoint(url);
    if (found) return found;
    try {
      const res = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(6000) });
      url = new URL(res.headers.get("location") ?? "", url).href === url ? "" : new URL(res.headers.get("location"), url).href;
    } catch {
      return null;
    }
  }
  return findPoint(url);
}

function findPoint(text) {
  let address = text;
  try {
    address = decodeURIComponent(text);
  } catch {
    // a stray % sign: read it as it is
  }
  // The pin of the place comes before the centre of the map
  const point = /!3d(-?\d{1,2}\.\d+)!4d(-?\d{1,3}\.\d+)/.exec(address) ?? /^(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)$/.exec(address) ?? /(-?\d{1,2}\.\d+)\s*,[\s+]*(-?\d{1,3}\.\d+)/.exec(address);
  return point && Math.abs(point[1]) <= 90 && Math.abs(point[2]) <= 180 ? [Number(point[1]), Number(point[2])] : null;
}

// Putting an apartment on the site, or taking it off
export async function setStatus(id, status) {
  const user = await requireUser("apartments");
  const apartment = await getApartment(id);
  if (!apartment || !["draft", "online"].includes(status)) return fail("Appartement introuvable.");
  if (status === "online" && !apartment.photos.length) return fail("Ajoutez d’abord au moins une photo.");
  await run("UPDATE apartments SET status = ? WHERE id = ?", status, apartment.id);
  await log(user, `${apartment.name} ${status === "online" ? "mis en ligne" : "retiré du site"}`);
  refresh();
  return ok(status === "online" ? `${apartment.name} est en ligne.` : `${apartment.name} n’est plus sur le site.`);
}

export async function saveInfo(id, _, data) {
  const user = await requireUser("apartments");
  const apartment = await getApartment(id);
  if (!apartment) return fail("Appartement introuvable.");
  const field = reader(data);
  const changed = changes(data);
  const values = onlyChanged(data, { name: field("name", 80), city: field("city", 60), district: field("district", 60), address: field("address", 160), check_in: field("check_in", 20), check_out: field("check_out", 20) });
  if (values.name === "" || values.city === "") return fail("Le nom et la ville sont obligatoires.");

  const numbers = { capacity: [1, 30], bedrooms: [0, 20], beds_double: [0, 20], beds_single: [0, 20], beds_sofa: [0, 20], bathrooms: [0, 20] };
  for (const [key, [min, max]] of Object.entries(numbers)) {
    if (!changed(key)) continue;
    values[key] = whole(field(key), min, max);
    if (typeof values[key] !== "number") return fail("Vérifiez les nombres de voyageurs, chambres, lits et salles de bain.");
  }
  if (changed("floor")) values.floor = whole(field("floor"), 0, 60);
  if ("floor" in values && values.floor === undefined) return fail("L’étage doit être un nombre, 0 pour le rez-de-chaussée.");

  // Accepts "34.021, -6.836" as well as a Google Maps link
  const place = changed("place") && field("place", 1000);
  const point = place ? await readPlace(place) : null;
  if (changed("place")) [values.lat, values.lng] = point ?? [null, null];
  if (place && !point) return fail("Position introuvable dans ce lien. Dans Google Maps sur ordinateur, faites un clic droit sur l’immeuble et copiez les deux nombres.");

  const texts = ["fr", "en", "es", "ar"].filter((l) => changed(`description_${l}`)).map((l) => [l, field(`description_${l}`, 4000)]);
  if (texts.length) values.description = JSON.stringify({ ...apartment.description, ...Object.fromEntries(texts) });
  const t = getDict("fr");
  for (const key of ["amenities", "rules"]) if (changed(key)) values[key] = JSON.stringify(Object.keys(t[key]).filter((k) => data.getAll(key).includes(k)));

  // The names of the columns are the ones written above, never what was sent
  const columns = Object.keys(values);
  if (columns.length) await run(`UPDATE apartments SET ${columns.map((c) => `${c} = ?`).join(", ")} WHERE id = ?`, ...Object.values(values), apartment.id);
  await logOnce(user, `Fiche de ${values.name ?? apartment.name} modifiée`);
  refresh();
  return ok("Enregistré.");
}

// Only ever read by the e-mails sent before the arrival and the departure
export async function saveWelcome(id, _, data) {
  const user = await requireUser("apartments");
  const apartment = await getApartment(id);
  if (!apartment) return fail("Appartement introuvable.");
  const [field, changed, old] = [reader(data), changes(data), await stayInfo(apartment.id)];
  const texts = (name) => ({ ...old[name], ...Object.fromEntries(["fr", "en"].filter((l) => changed(`${name}_${l}`)).map((l) => [l, field(`${name}_${l}`, 1500)])) });
  await saveStayInfo(apartment.id, { ...old, access: texts("access"), leaving: texts("leaving"), ...onlyChanged(data, { wifi_name: field("wifi_name", 80), wifi_password: field("wifi_password", 80) }) });
  await logOnce(user, `${apartment.name} : informations d’arrivée et de départ modifiées`);
  refresh();
  return ok("Enregistré.");
}

// The usual price, straight from the list of apartments
export async function savePrice(id, _, data) {
  const user = await requireUser("apartments");
  const price = whole(reader(data)("price"), 1);
  if (!price) return fail("Écrivez le prix en chiffres, sans centimes.");
  const row = await get("UPDATE apartments SET price = ? WHERE id = ? RETURNING name", price, id);
  if (!row) return fail("Appartement introuvable.");
  await log(user, `Prix de ${row.name} : ${money(price)} la nuit`);
  refresh();
  return ok("Prix enregistré.");
}

export async function savePrices(id, _, data) {
  const user = await requireUser("apartments");
  const field = reader(data);
  const [price, weekend, month] = ["price", "price_weekend", "price_month"].map((k) => whole(field(k), 1));
  const cleaning = whole(field("cleaning")) ?? (field("cleaning") ? undefined : 0);
  const minimum = whole(field("min_nights"), 1, 365);
  if ([price, weekend, month, cleaning].includes(undefined)) return fail("Les prix sont des nombres entiers de dirhams.");
  if (!minimum) return fail("Le séjour minimum est d’au moins 1 nuit.");
  if (weekend && !price) return fail("Indiquez aussi le prix des autres nuits.");
  const row = await get("UPDATE apartments SET price = ?, price_weekend = ?, price_month = ?, cleaning = ?, min_nights = ? WHERE id = ? RETURNING name", price, weekend, month, cleaning, minimum, id);
  if (!row) return fail("Appartement introuvable.");
  await log(user, `Prix de ${row.name} : ${price ? money(price) : "sans prix"} la nuit${weekend ? `, ${money(weekend)} le week-end` : ""}${month ? `, ${money(month)} le mois` : ""}`);
  refresh();
  return ok("Prix enregistrés. Ils sont déjà sur le site.");
}

export async function addSeason(id, _, data) {
  const user = await requireUser("apartments");
  const field = reader(data);
  const apartment = await getApartment(id);
  if (!apartment) return fail("Appartement introuvable.");
  const [name, first, last] = [field("name", 60), field("first_day", 10), field("last_day", 10)];
  const [price, weekend] = [whole(field("price"), 1), whole(field("price_weekend"), 1)];
  if (!name) return fail("Donnez un nom à la période, par exemple « Été ».");
  if (!isDate(first) || !isDate(last) || last < first) return fail("Vérifiez les deux dates de la période.");
  if (!price || weekend === undefined) return fail("Indiquez le prix par nuit, en dirhams.");
  await run("INSERT INTO seasons (apartment_id, name, first_day, last_day, price, price_weekend) VALUES (?, ?, ?, ?, ?, ?)", apartment.id, name, first, last, price, weekend);
  await log(user, `${apartment.name} : période ${name} ajoutée, ${money(price)} la nuit`);
  refresh();
  return ok("Période ajoutée.");
}

export async function deleteSeason(id) {
  const user = await requireUser("apartments");
  const row = await get("DELETE FROM seasons WHERE id = ? RETURNING name", id);
  if (row) await log(user, `Période ${row.name} supprimée`);
  refresh();
  return ok("Période supprimée.");
}

export async function moveApartment(id) {
  await requireUser("apartments");
  await tx(async (q) => {
    const rows = await q.all("SELECT id FROM apartments WHERE status <> 'archived' ORDER BY position, id");
    const at = rows.findIndex((r) => r.id === id);
    if (at < 1) return;
    [rows[at - 1], rows[at]] = [rows[at], rows[at - 1]];
    for (const [position, r] of rows.entries()) await q.run("UPDATE apartments SET position = ? WHERE id = ?", position, r.id);
  });
  refresh();
  return null;
}

// Bookings must stay in the accounts, and the rates in the journal, so an apartment that had some is only put away
export async function deleteApartment(id) {
  const user = await requireUser("apartments");
  const apartment = await getApartment(id);
  if (!apartment) return fail("Appartement introuvable.");
  const { used } = await get("SELECT EXISTS (SELECT 1 FROM bookings WHERE apartment_id = ?1) OR EXISTS (SELECT 1 FROM affiliation_log WHERE apartment_id = ?1) AS used", apartment.id);
  if (used) {
    await run("UPDATE apartments SET status = 'archived' WHERE id = ?", apartment.id);
    await log(user, `Appartement ${apartment.name} archivé`);
  } else {
    await run("DELETE FROM apartments WHERE id = ?", apartment.id);
    for (const p of apartment.photos) await removePhoto(dataDir, p.src.split("/").pop());
    await log(user, `Appartement ${apartment.name} supprimé`);
  }
  refresh();
  redirect("/gestion/appartements");
}

/* ---------- photos ---------- */

export async function orderPhotos(apartmentId, ids) {
  await requireUser("apartments");
  if (!Array.isArray(ids)) return;
  await tx(async (q) => {
    for (const [position, id] of ids.slice(0, 200).entries()) await q.run("UPDATE photos SET position = ? WHERE id = ? AND apartment_id = ?", position, Number(id), Number(apartmentId));
  });
  refresh();
}

export async function saveCaption(id, _, data) {
  await requireUser("apartments");
  const photo = await get("SELECT caption FROM photos WHERE id = ?", id);
  if (!photo) return fail("Photo introuvable.");
  const old = JSON.parse(photo.caption);
  const [fr, en] = ["fr", "en"].map((l) => (changes(data)(l) ? reader(data)(l) : old[l] ?? ""));
  // The Spanish and Arabic captions no longer match once the text has changed. They are kept aside, for the day it changes back.
  const same = (c) => (c.fr ?? "") === fr && (c.en ?? "") === en;
  const { was = old } = old;
  if (!same(old)) await run("UPDATE photos SET caption = ? WHERE id = ?", JSON.stringify(same(was) ? was : { fr, en, was }), id);
  refresh();
  return ok("Enregistré.");
}

export async function deletePhoto(id) {
  const user = await requireUser("apartments");
  const row = await get("DELETE FROM photos WHERE id = ? RETURNING file, apartment_id", id);
  if (!row) return null;
  await removePhoto(dataDir, row.file);
  const { name } = await get("SELECT name FROM apartments WHERE id = ?", row.apartment_id);
  await log(user, `${name} : une photo supprimée`);
  refresh();
  return ok("Photo supprimée.");
}

/* ---------- availability ---------- */

export async function addBlock(id, _, data) {
  const user = await requireUser("apartments");
  const field = reader(data);
  const apartment = await getApartment(id);
  if (!apartment) return fail("Appartement introuvable.");
  const [from, to] = [field("from", 10), field("to", 10)];
  const error = await blockNights(apartment.id, from, to, field("note", 120));
  if (!error) await log(user, `${apartment.name} : dates bloquées du ${from} au ${to}`);
  refresh();
  return answer(error, "Dates bloquées.");
}

export async function removeBlock(id) {
  const user = await requireUser("apartments");
  await unblock(id);
  await log(user, "Dates débloquées");
  refresh();
  return ok("Dates débloquées.");
}

export async function saveIcal(id, _, data) {
  const user = await requireUser("apartments");
  const url = reader(data)("ical_url", 600);
  if (url && !/^https:\/\/[^\s/]+\/\S+$/.test(url)) return fail("Collez le lien complet donné par Airbnb, il commence par https.");
  await run("UPDATE apartments SET ical_url = ?, ical_synced_at = NULL, ical_error = '' WHERE id = ?", url, id);
  if (!url) await run("DELETE FROM ical_nights WHERE apartment_id = ?", id);
  const apartment = await getApartment(id);
  await syncIcal(apartment, 0);
  const { ical_error: problem } = await getApartment(id);
  await log(user, `${apartment.name} : calendrier Airbnb ${url ? "relié" : "retiré"}`);
  refresh();
  if (!url) return ok("Calendrier retiré.");
  return problem ? fail(`Le calendrier ne répond pas (${problem}). Vérifiez le lien.`) : ok("Calendrier relié. Les nuits prises sur Airbnb sont bloquées ici.");
}

/* ---------- bookings ---------- */

export async function addBooking(_, data) {
  const user = await requireUser("bookings");
  const admin = user.role === "admin";
  const field = reader(data);
  const name = field("name", 120);
  if (!name) return fail("Indiquez le nom du client.");
  const price = admin ? whole(field("price")) : null;
  if (price === undefined) return fail("Le prix convenu est un nombre entier de dirhams.");
  const months = whole(field("months"), 0, 12) ?? 0;
  const { booking, error } = await createBooking({
    apartmentId: Number(field("apartment")),
    from: field("from", 10),
    to: field("to", 10),
    months,
    guests: Number(field("guests")),
    name,
    email: field("email", 160),
    phone: field("phone", 40),
    note: field("note", 1000),
    payment: field("payment") === "transfer" ? "transfer" : "cash",
    lang: ["fr", "en", "es", "ar"].includes(field("lang")) ? field("lang") : "fr",
    referrerId: admin ? Number(field("referrer")) || null : user.id,
    price,
    source: "agence",
    user,
  });
  if (error === "price") return fail(admin ? "Cet appartement n’a pas de prix pour ce séjour. Indiquez le prix convenu." : "Cet appartement n’a pas encore de prix. Demandez à l’administrateur.");
  if (error) return fail({ taken: "Une partie de ces nuits est déjà prise.", dates: "Vérifiez les dates.", guests: "L’appartement n’accueille pas autant de personnes.", gone: "Choisissez un appartement." }[error]);
  after(() => mailBooking(booking));
  refresh();
  redirect(`/gestion/reservations/${booking.id}`);
}

export async function cancel(id, _, data) {
  const user = await requireUser("payouts");
  const field = reader(data);
  const refund = whole(field("refund"));
  if (refund === undefined) return fail("Le montant à rembourser est un nombre entier de dirhams.");
  const before = await getBooking(id);
  const error = await cancelBooking(id, user);
  const told = !error && canTellGuest(before);
  if (!error) after(() => mailCancelled(before, { byAgency: field("by") === "agence", reason: field("reason", 500), refund }));
  refresh();
  return answer(error, `Réservation annulée, les nuits sont de nouveau libres.${told ? " Un e-mail part au client." : ""}`);
}

export async function changeStay(id, _, data) {
  const user = await requireUser("payouts");
  const field = reader(data);
  const price = whole(field("price"));
  if (price === undefined) return fail("Le prix total est un nombre entier de dirhams.");
  const before = await getBooking(id);
  const result = await changeBooking(id, { from: field("from", 10), to: field("to", 10), price }, user);
  const booking = await getBooking(id);
  const changed = !result.error && ["check_in", "check_out", "total"].some((key) => booking[key] !== before[key]);
  if (changed) after(() => mailChanged(before, booking));
  refresh();
  return changed && canTellGuest(booking) ? ok(`${result.ok} Un e-mail part au client.`) : result;
}

// The person who welcomes the guests also takes the cash
export async function markPaid(id, paid) {
  const user = await requireUser("tasks");
  let told = false;
  if ((await setPaid(id, paid === true, user)) && paid === true) {
    const booking = await getBooking(id);
    told = canTellGuest(booking);
    if (told) after(() => mailPaid(booking));
  }
  refresh();
  return ok(paid === true ? `Réservation réglée.${told ? " Un e-mail part au client." : ""}` : "Réservation marquée comme non réglée.");
}

export async function assignReferrer(id, _, data) {
  const user = await requireUser("payouts");
  const before = await getBooking(id);
  const error = await setReferrer(id, Number(data.get("referrer")) || null, user);
  const booking = await getBooking(id);
  // Only the person who has just received it is told, not the one who had it
  const told = !error && booking.referrer_id !== before.referrer_id && (await canWriteTo(booking.referrer_id));
  if (told) after(() => mailReferrer(booking));
  refresh();
  return answer(error, told ? `Enregistré. Un e-mail part à ${booking.referrer}.` : "Enregistré.");
}

/* ---------- commissions ---------- */

// In hundredths, read digit by digit: "12,5" is 1250. Gives "" when nothing is typed, null when it is not a rate.
function readRate(data) {
  const text = reader(data)("rate_value", 20).replace(/\s|%|dhs?|mad/gi, "");
  if (!text) return "";
  const [, units, rest = ""] = /^(\d{1,6})(?:[.,](\d{1,2}))?$/.exec(text) ?? [];
  const rate = { rate_type: data.get("rate_type") === "fixed" ? "fixed" : "percent", rate_value: Number(units) * 100 + Number(rest.padEnd(2, "0")) };
  return rate.rate_value <= (rate.rate_type === "percent" ? 10_000 : 10_000_000) ? rate : null;
}
const wrongRate = "Indiquez un pourcentage entre 0 et 100, ou un montant en dirhams, avec deux chiffres après la virgule au plus.";

// Somebody whose usual rate has changed is told, not those who only follow the default rate or have another one for an apartment
async function changeRate(admin, userId, apartmentId, rate) {
  const before = pickRate(await allRates(), userId);
  const error = await tx((q) => setRate(q, admin, userId, apartmentId, rate));
  const now = pickRate(await allRates(), userId);
  const person = !error && userId && (await get("SELECT id FROM users WHERE id = ? AND active = 1", userId));
  if (person && rateText(before.rate_type, before.rate_value) !== rateText(now.rate_type, now.rate_value)) after(() => mailRate(userId, before, now));
  return error;
}

// The rate of one person or (null) of everybody, for the apartment chosen in the form or for all of them
export async function saveRate(userId, _, data) {
  const user = await requireUser("payouts");
  const rate = readRate(data);
  if (!rate) return fail(wrongRate);
  const apartmentId = data.has("apartment") ? Number(data.get("apartment")) || 0 : null;
  const error = await changeRate(user, userId, apartmentId, rate);
  refresh();
  return answer(error, "Taux enregistré. Il s’applique aux prochaines réservations.");
}

export async function removeRate(userId, apartmentId) {
  const user = await requireUser("payouts");
  if (userId === null && apartmentId === null) return fail("Le taux par défaut se change, il ne se retire pas. Écrivez 0 pour ne plus rien verser.");
  const error = await changeRate(user, userId, apartmentId, null);
  refresh();
  return answer(error, "Taux retiré.");
}

function readPayment(data) {
  const field = reader(data);
  return { paidOn: field("paid_on"), method: field("method"), reference: field("reference", 60) };
}

export async function pay(userId, _, data) {
  const user = await requireUser("payouts");
  // Without the total that was on the screen, nothing is paid
  const { id, amount, error } = await payCommissions(userId, data.getAll("line").map(Number), user, { ...readPayment(data), expected: Number(data.get("expected") ?? NaN) });
  const told = amount > 0 && (await canWriteTo(userId)); // nothing to announce when the deductions took it all
  if (told) after(() => mailPayment(id));
  refresh();
  return answer(error, `${centimes(amount ?? 0)} marqués comme payés.${told ? " Un e-mail part à cette personne." : ""}`);
}

export async function editPayment(id, _, data) {
  const user = await requireUser("payouts");
  const error = await correctPayment(id, readPayment(data), user);
  refresh();
  return answer(error, "Paiement corrigé.");
}

/* ---------- team ---------- */

const brings = (role) => role === "commercial" || role === "courtier";
const phoneUsed = "Ce numéro de téléphone est déjà celui de quelqu’un d’autre.";

function readPerson(data) {
  const field = reader(data);
  const person = { name: field("name", 80), email: field("email", 160).toLowerCase() || null, phone: field("phone", 40), role: field("role") };
  if (!person.name) return { error: "Indiquez un nom." };
  if (!Object.hasOwn(roles, person.role)) return { error: "Choisissez un rôle." };
  if (person.email && !emailOk(person.email)) return { error: "Adresse e-mail non valide." };
  if (!person.email && person.role !== "courtier") return { error: "L’e-mail est obligatoire, il sert à se connecter." };
  const bank = readBank(field("bank", 60));
  if (bank === null) return { error: "Vérifiez le RIB : 24 chiffres, ou un IBAN." };
  // The team form has neither field: null keeps what the affiliate had
  return { person, details: { city: data.has("city") ? field("city", 60) : null, bank: data.has("bank") ? bank : null } };
}

export async function createPerson(_, data) {
  const user = await requireUser("team");
  const { person, details, error } = readPerson(data);
  if (error) return fail(error);
  const rate = brings(person.role) ? readRate(data) : "";
  if (rate === null) return fail(wrongRate);
  const password = person.email ? randomCode(12) : null;
  let id;
  try {
    const hash = password && (await hashPassword(password));
    id = await tx(async (q) => {
      if (person.role === "courtier" && (await phoneTaken(q, person.phone))) return null;
      const { lastInsertRowid } = await q.run(
        "INSERT INTO users (name, email, phone, role, password, code, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
        person.name, person.email, person.phone, person.role, hash, brings(person.role) ? await newCode(person.name, q) : null, nowIso(),
      );
      if (rate) await setRate(q, user, lastInsertRowid, null, rate); // else the default rate applies
      if (person.role === "courtier") await keepAffiliate(q, lastInsertRowid, { ...details, active: true, joins: true, vouched: Boolean(person.email) }, user);
      return lastInsertRowid;
    });
  } catch (e) {
    if (isDuplicate(e)) return fail("Cet e-mail est déjà utilisé.");
    throw e;
  }
  if (!id) return fail(phoneUsed);
  if (person.role === "courtier") after(() => mailWelcome(id));
  await log(user, `${roles[person.role]} ${person.name} ajouté${person.role === "courtier" ? "" : " à l’équipe"}`);
  refresh();
  return { ok: person.role === "courtier" ? `${person.name} est affilié. Son lien est sur sa fiche.` : `${person.name} est dans l’équipe.`, secret: password, email: person.email };
}

export async function savePerson(id, _, data) {
  const user = await requireUser("team");
  const { person, details, error } = readPerson(data);
  if (error) return fail(error);
  const old = await get("SELECT role, active, email, phone, code FROM users WHERE id = ?", id);
  if (!old) return fail("Personne introuvable.");
  const [was, is] = [old.role === "courtier", person.role === "courtier"];
  if (was && !(await getAffiliate(id))) return fail("Ce compte a été supprimé."); // the page was still open
  // The access of an affiliate follows their status, which has its own buttons
  const active = was ? Boolean(old.active) : data.get("active") === "1";
  if (id === user.id && (person.role !== "admin" || !active)) return fail("Vous ne pouvez pas retirer votre propre accès.");
  let saved;
  try {
    saved = await tx(async (q) => {
      if (is && (!was || phoneKey(person.phone) !== phoneKey(old.phone)) && (await phoneTaken(q, person.phone, id))) return false;
      const code = old.code ?? (brings(person.role) ? await newCode(person.name, q) : null);
      await q.run("UPDATE users SET name = ?, email = ?, phone = ?, role = ?, active = ?, code = ? WHERE id = ?", person.name, person.email, person.phone, person.role, active ? 1 : 0, code, id);
      if (is) await keepAffiliate(q, id, { ...details, active, joins: !was, vouched: person.email && (!was || person.email !== old.email) }, user);
      return true;
    });
  } catch (e) {
    if (isDuplicate(e)) return fail("Cet e-mail est déjà utilisé.");
    throw e;
  }
  if (!saved) return fail(phoneUsed);
  if (is && !was && active) after(() => mailWelcome(id));
  if ((!active && !is) || !person.email || was !== is) await run("DELETE FROM sessions WHERE user_id = ?", id);
  await log(user, `Fiche de ${person.name} modifiée${active || is ? "" : ", accès coupé"}`);
  refresh();
  if (was !== is) redirect(is ? `/gestion/affilies/${id}` : `/gestion/equipe/${id}`);
  return ok("Enregistré.");
}

export async function resetPassword(id) {
  const user = await requireUser("team");
  const person = await get("SELECT name, email FROM users WHERE id = ?", id);
  if (!person?.email) return fail("Ajoutez d’abord une adresse e-mail.");
  const password = randomCode(12);
  await run("UPDATE users SET password = ? WHERE id = ?", await hashPassword(password), id);
  await run("DELETE FROM sessions WHERE user_id = ?", id);
  await vouchFor(id); // the owner hands the password over in person
  await log(user, `Nouveau mot de passe pour ${person.name}`);
  return { ok: "Nouveau mot de passe créé.", secret: password, email: person.email };
}

/* ---------- affiliates ---------- */

// Suspends an affiliate, or lets them back in
export async function decideAffiliate(id, status) {
  const user = await requireUser("affiliates");
  const from = (await getAffiliate(id))?.status;
  const error = await setAffiliateStatus(id, status, user);
  if (!error) after(() => (from === "refused" ? mailWelcome(id) : mailDecision(id, status === "active")));
  refresh();
  return answer(error, status === "active" ? "Compte actif, son lien fonctionne." : "Compte suspendu.");
}

export async function deleteAffiliate(id) {
  const user = await requireUser("affiliates");
  const error = await removeAffiliate(id, user);
  refresh();
  if (error) return fail(error);
  redirect("/gestion/affilies");
}

/* ---------- tasks ---------- */

// Admins manage every task, the others theirs and those nobody has taken
async function taskFor(user, id) {
  const task = await get("SELECT * FROM tasks WHERE id = ?", id);
  return task && (user.role === "admin" || !task.user_id || task.user_id === user.id) ? task : null;
}

export async function addTask(_, data) {
  const user = await requireUser("tasks");
  const field = reader(data);
  const [title, day] = [field("title"), field("day", 10)];
  if (!title || !isDate(day)) return fail("Indiquez la tâche et le jour.");
  const person = user.role === "admin" ? await get("SELECT id FROM users WHERE id = ? AND active = 1 AND role IN ('admin', 'accueil')", Number(field("user")) || 0) : user;
  const apartment = await get("SELECT id FROM apartments WHERE id = ?", Number(field("apartment")) || 0);
  await run("INSERT INTO tasks (kind, day, title, apartment_id, user_id) VALUES ('other', ?, ?, ?, ?)", day, title, apartment?.id ?? null, person?.id ?? null);
  refresh();
  return ok("Tâche ajoutée.");
}

export async function toggleTask(id) {
  const user = await requireUser("tasks");
  const task = await taskFor(user, id);
  if (task) await run("UPDATE tasks SET done_at = ?, done_by = ? WHERE id = ?", task.done_at ? null : nowIso(), task.done_at ? null : user.id, id);
  refresh();
  return task ? ok(task.done_at ? "Tâche à refaire." : "Tâche faite.") : null;
}

export async function assignTask(id, _, data) {
  await requireUser("team");
  const person = await get("SELECT id, name FROM users WHERE id = ? AND active = 1 AND role IN ('admin', 'accueil')", Number(data.get("user")) || 0);
  await run("UPDATE tasks SET user_id = ? WHERE id = ?", person?.id ?? null, id);
  refresh();
  return { ok: person ? `Confiée à ${person.name}.` : "Pour toute l’équipe." };
}

export async function deleteTask(id) {
  const user = await requireUser("tasks");
  if (await taskFor(user, id)) await run("DELETE FROM tasks WHERE id = ? AND kind = 'other'", id);
  refresh();
  return ok("Tâche supprimée.");
}

/* ---------- messages, settings ---------- */

export async function toggleMessage(id) {
  await requireUser("messages");
  const row = await get("UPDATE messages SET read_at = CASE WHEN read_at IS NULL THEN ? END WHERE id = ? RETURNING read_at", nowIso(), id);
  refresh();
  return row ? ok(row.read_at ? "Message marqué comme lu." : "Message marqué comme non lu.") : null;
}

export async function deleteMessage(id) {
  const user = await requireUser("messages");
  if (!can(user, "settings")) return fail("Seul un administrateur peut supprimer un message.");
  await run("DELETE FROM messages WHERE id = ?", id);
  refresh();
  return ok("Message supprimé.");
}

export async function saveReferralDays(_, data) {
  const user = await requireUser("settings");
  const days = whole(reader(data)("referral_days"), 1, 365);
  if (!days) return fail("Indiquez un nombre de jours, entre 1 et 365.");
  await saveSettings({ referral_days: String(days) });
  await log(user, `Durée des liens d’affiliation : ${days} jour${days > 1 ? "s" : ""}`);
  refresh();
  return ok("Enregistré.");
}

export async function saveAgency(_, data) {
  const user = await requireUser("settings");
  const field = reader(data);
  const values = onlyChanged(data, { whatsapp: fullNumber(field("whatsapp", 30)), email: field("email", 160), phone: field("phone", 40) });
  if (values.whatsapp && !/^\+?[1-9]\d{8,14}$/.test(values.whatsapp)) return fail("Vérifiez le numéro WhatsApp, par exemple 06 00 00 00 00 ou +33 6 00 00 00 00.");
  if (values.email && !emailOk(values.email)) return fail("Adresse e-mail non valide.");
  await saveSettings(values);
  await logOnce(user, "Réglages de l’agence modifiés");
  refresh();
  return ok("Enregistré. Le site est à jour.");
}

export async function saveBank(_, data) {
  const user = await requireUser("settings");
  await saveSettings({ bank: reader(data)("bank", 600) });
  await log(user, "Coordonnées bancaires de l’agence modifiées");
  refresh();
  return ok("Coordonnées bancaires enregistrées.");
}

export async function saveMails(_, data) {
  const user = await requireUser("settings");
  const field = reader(data);
  const values = onlyChanged(data, { google_review: field("google_review", 400), policy_fr: field("policy_fr", 1500), policy_en: field("policy_en", 1500) });
  if (values.google_review && !/^https:\/\/[^\s/]+\/\S+$/.test(values.google_review)) return fail("Collez le lien complet de votre fiche Google, il commence par https.");
  await saveSettings(values);
  await logOnce(user, "Réglages des e-mails modifiés");
  refresh();
  return ok("Enregistré.");
}

export async function saveLegal(_, data) {
  const user = await requireUser("settings");
  const field = reader(data);
  await saveSettings(onlyChanged(data, { legal_name: field("legal_name", 160), legal_address: field("legal_address", 240), legal_notice: field("legal_notice", 80) }));
  await logOnce(user, "Page de confidentialité modifiée");
  refresh();
  return ok("Enregistré. Le site est à jour.");
}
