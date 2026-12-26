// Prices shown in euros or dollars: the country, the visitor's choice, the rates. Never what is booked.
import assert from "node:assert/strict";
import { test } from "node:test";
import { cookieJar, useTestDatabase } from "./setup.mjs";

await useTestDatabase();
const { converted, currencyOf, priceIn } = await import("../lib/currency.js");
const { countryOf, countryOfLanguage, currentRates, visitorCurrency } = await import("../lib/server/currency.js");
const { get, run } = await import("../lib/server/db.js");

const DAY = 86400000;
const keep = (rates) => run("INSERT INTO settings (key, value) VALUES ('rates', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", JSON.stringify(rates));
const answer = (mad) => async () => ({ ok: true, json: async () => ({ mad }) });

test("conversion en nombres entiers, arrondie à l’unité", () => {
  assert.equal(converted(750, 90699), 68); // 68.02
  assert.equal(converted(2250, 90699), 204); // 204.07
  assert.equal(converted(5, 100000), 1, "la moitié monte");
  assert.equal(converted(0, 90699), 0);
  assert.equal(converted(9999999, 199999), 1999990);
});

test("écriture du prix dans chaque langue, en dirhams sans devise", () => {
  const euro = { code: "EUR", rate: 90699 };
  assert.equal(priceIn(euro, 750, "fr-FR"), "68\u00a0€");
  assert.equal(priceIn(euro, 750, "en-GB"), "€68");
  assert.equal(priceIn({ code: "USD", rate: 97135 }, 30000, "fr-FR"), "2\u00a0914\u00a0$");
  for (const none of [null, undefined, { code: "MAD", rate: 0 }]) assert.equal(priceIn(none, 750, "fr-FR"), "750\u00a0DH");
});

test("chaque pays a sa monnaie", () => {
  for (const [country, code] of [["MA", "MAD"], ["FR", "EUR"], ["ES", "EUR"], ["GB", "EUR"], ["DZ", "EUR"], ["SN", "EUR"], ["US", "USD"], ["CA", "USD"], ["AE", "USD"], ["JP", "USD"]]) assert.equal(currencyOf(country), code, country);
});

test("pays trouvé avec l’adresse, sans rien demander à personne", () => {
  globalThis.fetch = () => assert.fail("aucune demande ne doit partir");
  for (const [ip, country] of [["105.158.0.1", "MA"], ["::ffff:105.158.0.1", "MA"], ["90.0.0.1", "FR"], ["2a01:e0a::1", "FR"], ["8.8.8.8", "US"]]) assert.equal(countryOf(ip), country, ip);
  for (const ip of ["local", "127.0.0.1", "::1", "192.168.1.10", "10.0.0.4", "172.20.0.1", "nimporte quoi", ""]) assert.equal(countryOf(ip), null, ip);
});

test("sans adresse utile, la langue du navigateur", () => {
  for (const [accepted, country] of [["fr-MA,fr;q=0.9", "MA"], ["fr-BE", "BE"], ["fr", "FR"], ["en-US,en;q=0.5", "US"], ["ar", "MA"], ["es", "ES"], ["", "MA"], ["*", "MA"], ["<script>", "MA"]]) assert.equal(countryOfLanguage(accepted), country, accepted);
});

test("taux : lus une fois, refusés s’ils sont absurdes, gardés si la source ne répond plus", async () => {
  let calls = 0;
  globalThis.fetch = async (url) => (calls++, url.includes("pages.dev") ? { ok: true, json: async () => ({ mad: { eur: 9, usd: 0.097 } }) } : answer({ eur: 0.090698884, usd: 0.097134967 })());
  const { EUR, USD } = await currentRates();
  assert.deepEqual([EUR, USD, calls], [90699, 97135, 2], "la première source disait n’importe quoi, la deuxième sert");
  globalThis.fetch = () => assert.fail("les taux du jour sont déjà connus");
  assert.equal((await currentRates()).EUR, 90699);

  globalThis.fetch = async () => { throw new Error("hors ligne"); };
  await keep({ EUR: 91000, USD: 97000, at: Date.now() - 5 * DAY });
  assert.equal((await currentRates()).EUR, 91000, "cinq jours : encore utiles");
  await keep({ EUR: 91000, USD: 97000, at: Date.now() - 31 * DAY });
  assert.equal(await currentRates(), null, "un mois : on revient aux dirhams");
  assert.equal(await visitorCurrency(), null);
});

test("le choix du visiteur passe avant son pays, un choix inventé ne compte pas", async () => {
  await keep({ EUR: 90699, USD: 97135, at: Date.now() });
  assert.deepEqual(await visitorCurrency(), { code: "MAD", rate: 0 });
  for (const [chosen, wanted] of [["EUR", { code: "EUR", rate: 90699 }], ["USD", { code: "USD", rate: 97135 }], ["MAD", { code: "MAD", rate: 0 }], ["GBP", { code: "MAD", rate: 0 }], ["toString", { code: "MAD", rate: 0 }]]) {
    cookieJar.set("hellorabat-devise", chosen);
    assert.deepEqual(await visitorCurrency(), wanted, chosen);
  }
  cookieJar.delete("hellorabat-devise");
});

test("les taux ne se mélangent pas aux réglages du propriétaire", async () => {
  const { getSettings, saveSettings } = await import("../lib/server/settings.js");
  assert.equal("rates" in (await getSettings()), false);
  await saveSettings({ phone: "0537000000", rates: "faux" });
  assert.equal(JSON.parse((await get("SELECT value FROM settings WHERE key = 'rates'")).value).EUR, 90699);
});
