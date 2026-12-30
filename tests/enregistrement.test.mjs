// What saves by itself in the team area: the sheets, the captions and the settings.
import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { flats, PASSWORD, useTestDatabase } from "./setup.mjs";

await useTestDatabase();
const actions = await import("../app/gestion/actions.js");
const { stayInfo } = await import("../lib/server/apartments.js");
const { logIn } = await import("../lib/server/auth.js");
const { all, get, run } = await import("../lib/server/db.js");
const { getSettings } = await import("../lib/server/settings.js");

const form = (values) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) for (const v of [value].flat()) data.append(name, v);
  return data;
};
const written = async () => (await all("SELECT action FROM history ORDER BY id")).map((h) => h.action);

beforeEach(async () => {
  globalThis.hellorabatTries?.clear();
  await logIn("admin@test.local", PASSWORD);
  await run("DELETE FROM history");
});

test("une fiche enregistrée à chaque champ quitté ne remplit pas l’Historique", async () => {
  for (const days of ["Clés", "Clés sur la table", "Clés sur la table, merci"]) {
    assert.ok((await actions.saveWelcome(flats.agdal, null, form({ leaving_fr: days }))).ok);
  }
  assert.deepEqual(await written(), ["Test Agdal : informations d’arrivée et de départ modifiées"]);

  // Another apartment, or an hour later, is another line
  assert.ok((await actions.saveWelcome(flats.ocean, null, form({ leaving_fr: "Poubelles" }))).ok);
  await run("UPDATE history SET at = ?", new Date(Date.now() - 2 * 3600000).toISOString());
  await actions.saveWelcome(flats.agdal, null, form({ leaving_fr: "Clés" }));
  assert.equal((await written()).length, 3);
});

test("le RIB a son propre bouton : les autres réglages n’y touchent pas, et chaque changement est noté", async () => {
  assert.ok((await actions.saveBank(null, form({ bank: "Banque Essai\nRIB 000" }))).ok);
  assert.ok((await actions.saveAgency(null, form({ whatsapp: "0600000000", phone: "0537000000", email: "agence@test.local", bank: "" }))).ok);
  const { bank, phone } = await getSettings();
  assert.deepEqual([bank, phone], ["Banque Essai\nRIB 000", "0537000000"]);
  await actions.saveBank(null, form({ bank: "Banque Essai\nRIB 111" }));
  assert.equal((await written()).filter((a) => a.startsWith("Coordonnées bancaires")).length, 2);
});

test("deux navigateurs ouverts en même temps : chacun n’écrit que ce qu’il a changé", async () => {
  const sheet = { name: "Test Agdal", city: "Rabat", district: "", address: "", place: "", capacity: "4", bedrooms: "1", beds_double: "1", beds_single: "0", beds_sofa: "0", bathrooms: "1", floor: "", check_in: "", check_out: "", description_fr: "", description_en: "", description_es: "", description_ar: "" };
  const save = (values, changed) => actions.saveInfo(flats.agdal, null, form({ ...sheet, ...values, changed }));
  const now = async () => ({ ...(await get("SELECT name, city, capacity, floor, check_in, lat, description, amenities FROM apartments WHERE id = ?", flats.agdal)) });
  const before = await now();

  assert.ok((await save({ check_in: "16 h", floor: "0" }, ["check_in", "floor"])).ok);
  assert.ok((await save({ description_en: "Bright", place: "34.02, -6.83" }, ["description_en", "place"])).ok);
  assert.ok((await save({ amenities: "wifi", description_fr: "Clair" }, ["amenities", "description_fr"])).ok);
  const { description, ...after } = await now();
  assert.deepEqual(after, { ...after, name: before.name, city: before.city, capacity: before.capacity, floor: 0, check_in: "16 h", lat: 34.02, amenities: '["wifi"]' });
  assert.deepEqual([JSON.parse(description).fr, JSON.parse(description).en], ["Clair", "Bright"]);

  // What was changed is still checked, and a name that is not a field does nothing
  assert.ok((await save({ name: "" }, ["name"])).error);
  assert.ok((await save({ capacity: "0" }, ["capacity"])).error);
  assert.ok((await save({ price: "1", status: "draft" }, ["price", "status"])).ok);
  assert.deepEqual({ ...(await get("SELECT price, status FROM apartments WHERE id = ?", flats.agdal)) }, { price: 600, status: "online" });

  await actions.saveWelcome(flats.agdal, null, form({ access_fr: "Porte 3", leaving_fr: "", wifi_name: "Agdal", wifi_password: "" }));
  await actions.saveWelcome(flats.agdal, null, form({ access_fr: "", access_en: "Door 3", leaving_fr: "", wifi_name: "", wifi_password: "secret-wifi", changed: ["access_en", "wifi_password"] }));
  const info = await stayInfo(flats.agdal);
  assert.deepEqual([info.access.fr, info.access.en, info.wifi_name, info.wifi_password], ["Porte 3", "Door 3", "Agdal", "secret-wifi"]);

  await actions.saveAgency(null, form({ whatsapp: "0600000000", phone: "0537111111", email: "" }));
  await actions.saveAgency(null, form({ whatsapp: "", phone: "", email: "agence@test.local", changed: "email" }));
  const { whatsapp, phone, email } = await getSettings();
  assert.deepEqual([whatsapp, phone, email], ["+212600000000", "0537111111", "agence@test.local"]);
});

test("un réglage refusé ne change rien", async () => {
  await actions.saveAgency(null, form({ whatsapp: "0600000000", phone: "1", email: "agence@test.local" }));
  assert.ok((await actions.saveAgency(null, form({ whatsapp: "06", phone: "2", email: "agence@test.local" }))).error);
  assert.equal((await getSettings()).phone, "1");
});

test("une légende annulée retrouve ses traductions", async () => {
  const first = { fr: "Salon", en: "Living room", es: "Salón", ar: "صالون" };
  await run("INSERT INTO photos (apartment_id, file, width, height, blur, caption, position) VALUES (?, 'legende.webp', 10, 10, '', ?, 90)", flats.agdal, JSON.stringify(first));
  const { id } = await get("SELECT id FROM photos WHERE file = 'legende.webp'");
  const now = async () => JSON.parse((await get("SELECT caption FROM photos WHERE id = ?", id)).caption);

  await actions.saveCaption(id, null, form({ fr: "Grand salon", en: "Living room" }));
  await actions.saveCaption(id, null, form({ fr: "Grand salon", en: "Large living room" }));
  const changed = await now();
  assert.deepEqual([changed.fr, changed.en, changed.es, changed.ar], ["Grand salon", "Large living room", undefined, undefined]);

  await actions.saveCaption(id, null, form({ fr: "Salon", en: "Living room" }));
  assert.deepEqual(await now(), first);
  await run("DELETE FROM photos WHERE id = ?", id);
});
