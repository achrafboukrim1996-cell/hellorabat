import { cache } from "react";
import { addDays, isDate, nightsBetween, today } from "../dates";
import { parseIcal } from "../ical";
import { all, get, nowIso, run, tx } from "./db";

const parse = (a) => a && { ...a, description: JSON.parse(a.description), amenities: JSON.parse(a.amenities), rules: JSON.parse(a.rules) };

// Texts typed by the agency exist in French at least; the other languages fall back on English, then French
export const inLang = (text, lang) => text[lang] || (lang !== "fr" && text.en) || text.fr || "";

const photoOf = (p) => ({ id: p.id, src: `/photos/${p.file}`, width: p.width, height: p.height, blurDataURL: p.blur, caption: JSON.parse(p.caption) });

async function complete(rows) {
  if (!rows.length) return [];
  const [photos, seasons] = await Promise.all([all("SELECT * FROM photos ORDER BY position, id"), all("SELECT * FROM seasons ORDER BY id")]);
  return rows.map((row) => ({
    ...parse(row),
    photos: photos.filter((p) => p.apartment_id === row.id).map(photoOf),
    seasons: seasons.filter((s) => s.apartment_id === row.id),
  }));
}

// Without a photo an apartment cannot be presented, so it stays out of the public pages
export const publicApartments = cache(async () => (await complete(await all("SELECT * FROM apartments WHERE status = 'online' ORDER BY position, id"))).filter((a) => a.photos.length));
export const publicApartment = async (slug) => (await publicApartments()).find((a) => a.slug === slug);
export const listApartments = async () => complete(await all("SELECT * FROM apartments ORDER BY status = 'archived', position, id"));
export const getApartment = async (id) => (await complete(await all("SELECT * FROM apartments WHERE id = ?", Number(id) || 0)))[0];

// What a guest is told before arriving and before leaving. The languages nobody wrote are left out.
export async function stayInfo(id) {
  const row = await get("SELECT * FROM stay_info WHERE apartment_id = ?", id);
  return { access: JSON.parse(row?.access ?? "{}"), leaving: JSON.parse(row?.leaving ?? "{}"), wifi_name: row?.wifi_name ?? "", wifi_password: row?.wifi_password ?? "" };
}
export async function saveStayInfo(id, { access, leaving, wifi_name, wifi_password }) {
  const [way, end] = [access, leaving].map((texts) => JSON.stringify(Object.fromEntries(Object.entries(texts).filter(([, text]) => text))));
  await run(
    `INSERT INTO stay_info (apartment_id, access, leaving, wifi_name, wifi_password) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT (apartment_id) DO UPDATE SET access = excluded.access, leaving = excluded.leaving, wifi_name = excluded.wifi_name, wifi_password = excluded.wifi_password`,
    id, way, end, wifi_name, wifi_password,
  );
}
export const withAccess = async () => new Set((await all("SELECT apartment_id FROM stay_info WHERE access <> '{}'")).map((r) => r.apartment_id));

// Turns a list of nights into [first night, day it is free again) pairs
export function toRanges(nights) {
  const ranges = [];
  for (const night of nights) {
    const last = ranges.at(-1);
    if (last && last[1] === night) last[1] = addDays(night, 1);
    else ranges.push([night, addDays(night, 1)]);
  }
  return ranges;
}

const takenSql = `SELECT night FROM nights WHERE apartment_id = ? AND night >= ? AND night < ?
  UNION SELECT night FROM ical_nights WHERE apartment_id = ? AND night >= ? AND night < ? ORDER BY night`;

export const takenNights = async (id, from, to, q = { all }) => (await q.all(takenSql, id, from, to, id, from, to)).map((r) => r.night);
// The same for a booking that changes dates: its own nights do not stand in its way
export async function takenByOthers({ id, apartment_id }, from, to, q = { all }) {
  const own = new Set((await q.all("SELECT night FROM nights WHERE booking_id = ?", id)).map((r) => r.night));
  return (await takenNights(apartment_id, from, to, q)).filter((night) => !own.has(night));
}

// Apartments with at least one night taken between two dates
export const busyApartments = async (from, to) =>
  new Set((await all("SELECT apartment_id FROM nights WHERE night >= ? AND night < ? UNION SELECT apartment_id FROM ical_nights WHERE night >= ? AND night < ?", from, to, from, to)).map((r) => r.apartment_id));

export const blockedRanges = async (id) => toRanges(await takenNights(id, today(), "9999"));

// Reads the Airbnb calendar again if the last reading is older than maxAge minutes. If Airbnb does not answer, the known nights stay blocked.
export async function syncIcal(apartment, maxAge = 15) {
  if (!apartment.ical_url) return;
  if (apartment.ical_synced_at && Date.now() - Date.parse(apartment.ical_synced_at) < maxAge * 60000) return;
  let ranges;
  let problem = "";
  try {
    const res = await fetch(apartment.ical_url, { cache: "no-store", signal: AbortSignal.timeout(8000) });
    const text = res.ok ? await res.text() : "";
    if (!text.includes("BEGIN:VCALENDAR")) throw new Error(`réponse inattendue (${res.status})`);
    ranges = parseIcal(text);
  } catch (error) {
    problem = error.name === "TimeoutError" ? "pas de réponse" : error.message;
  }
  await tx(async (q) => {
    if (ranges) {
      const now = today();
      const limit = addDays(now, 800);
      await q.run("DELETE FROM ical_nights WHERE apartment_id = ?", apartment.id);
      for (const [start, end] of ranges) {
        for (let night = start < now ? now : start; night < end && night < limit; night = addDays(night, 1)) {
          await q.run("INSERT INTO ical_nights (apartment_id, night) VALUES (?, ?) ON CONFLICT DO NOTHING", apartment.id, night);
        }
      }
    }
    await q.run("UPDATE apartments SET ical_synced_at = ?, ical_error = ? WHERE id = ?", nowIso(), problem, apartment.id);
  });
}

export async function blockNights(apartmentId, from, to, note) {
  if (!isDate(from) || !isDate(to) || to <= from) return "Choisissez une première nuit et un jour de fin.";
  if (nightsBetween(from, to) > 730) return "Deux ans au maximum.";
  return tx(async (q) => {
    if ((await q.all("SELECT night FROM nights WHERE apartment_id = ? AND night >= ? AND night < ?", apartmentId, from, to)).length) return "Une partie de ces nuits est déjà prise.";
    const { lastInsertRowid } = await q.run("INSERT INTO blocks (apartment_id, first_night, free_day, note) VALUES (?, ?, ?, ?)", apartmentId, from, to, note);
    for (let night = from; night < to; night = addDays(night, 1)) await q.run("INSERT INTO nights (apartment_id, night, block_id) VALUES (?, ?, ?)", apartmentId, night, lastInsertRowid);
    return null;
  });
}

export const listBlocks = (id) => all("SELECT * FROM blocks WHERE apartment_id = ? AND free_day > ? ORDER BY first_night", id, today());
export const unblock = (id) => run("DELETE FROM blocks WHERE id = ?", id);

export async function freeSlug(name, ownId = 0) {
  const base = name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "appartement";
  for (let i = 1; ; i++) {
    const slug = i === 1 ? base : `${base}-${i}`;
    if (!(await get("SELECT id FROM apartments WHERE slug = ? AND id <> ?", slug, ownId))) return slug;
  }
}
