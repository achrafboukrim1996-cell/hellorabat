import fs from "node:fs";
import path from "node:path";
import { Reader } from "mmdb-lib";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { CURRENCY_COOKIE, currencyOf, symbols } from "../currency";
import { clientIp } from "./auth";
import { get, run } from "./db";

const HOUR = 3600000;
// The same free daily rates at two addresses. Nothing about the visitor is sent there.
const sources = ["https://latest.currency-api.pages.dev/v1/currencies/mad.json", "https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@latest/v1/currencies/mad.json"];

// What one dirham is worth, in millionths. A number that cannot be right is refused.
function readRates(answer) {
  const [EUR, USD] = [answer?.mad?.eur, answer?.mad?.usd].map((n) => Math.round(n * 1000000));
  return [EUR, USD].every((n) => n > 50000 && n < 200000) ? { EUR, USD, at: Date.now() } : null;
}

let nextTry = 0;
async function fetchRates() {
  if (Date.now() < nextTry) return null;
  nextTry = Date.now() + HOUR / 4;
  for (const url of sources) {
    const rates = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(3000) }).then((res) => (res.ok ? res.json() : null)).then(readRates).catch(() => null);
    if (!rates) continue;
    await run("INSERT INTO settings (key, value) VALUES ('rates', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", JSON.stringify(rates));
    return rates;
  }
  return null;
}

// Read again twice a day, without making the visitor wait. After a month without an answer, prices are in dirhams only.
export async function currentRates() {
  const row = await get("SELECT value FROM settings WHERE key = 'rates'");
  const known = row && JSON.parse(row.value);
  if (!known) return fetchRates();
  const age = Date.now() - known.at;
  if (age > 12 * HOUR) fetchRates().catch(() => {});
  return age < 30 * 24 * HOUR ? known : null;
}

// A list of countries kept with the site: the address of a visitor is looked up here and never leaves the server
const list = path.join(process.cwd(), "node_modules", "@ip-location-db", "geo-whois-asn-country-mmdb", "geo-whois-asn-country.mmdb");
const inside = /^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|::1$|f[cd]|fe80:|local$)/i;

export function countryOf(ip) {
  const address = ip.replace(/^::ffff:/i, "");
  if (inside.test(address)) return null;
  try {
    globalThis.hellorabatCountries ??= new Reader(fs.readFileSync(list));
    return globalThis.hellorabatCountries.get(address)?.country_code ?? null;
  } catch {
    return null;
  }
}

// Only when the address says nothing: "de-DE" is Germany, "fr" alone is taken as France, Arabic as Morocco
export function countryOfLanguage(accepted) {
  try {
    const language = new Intl.Locale(accepted.split(/[,;]/)[0].trim());
    return language.region ?? (language.language === "ar" ? "MA" : language.maximize().region);
  } catch {
    return "MA";
  }
}

// { code, rate } for this visitor: their own choice, else their country. null when the rates are not known.
export const visitorCurrency = cache(async () => {
  const rates = await currentRates();
  if (!rates) return null;
  const chosen = (await cookies()).get(CURRENCY_COOKIE)?.value;
  const code = Object.hasOwn(symbols, chosen ?? "") ? chosen : currencyOf(countryOf(await clientIp()) ?? countryOfLanguage((await headers()).get("accept-language") ?? ""));
  return { code, rate: rates[code] ?? 0 };
});
