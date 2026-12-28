import { randomBytes } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { crc32 } from "node:zlib";
import { today } from "../dates";
import { dataDir, get, nowIso, run } from "./db";
import { listPhotos, readPhoto } from "./files";

// Copies of the whole database, kept next to it: one a day, made by the site itself (instrumentation.js).
// The copies made before a migration (migrations.js) are in the same folder under other names, and are never deleted here.
export const KEPT = 30; // written on the privacy page too
const folder = path.join(dataDir, "sauvegardes");
const DAILY = /^jour-\d{4}-\d{2}-\d{2}\.db$/;
const DRAFT = /\.tmp$/;
const DAY = 86400000;

// A complete copy, read again before it counts: a damaged one is worse than none
async function copy() {
  await fs.mkdir(folder, { recursive: true });
  const draft = path.join(folder, `${randomBytes(6).toString("hex")}.tmp`);
  try {
    await run("VACUUM INTO ?", draft);
    const { DatabaseSync } = process.getBuiltinModule("node:sqlite");
    const check = new DatabaseSync(draft, { readOnly: true });
    try {
      const { integrity_check: state } = check.prepare("PRAGMA integrity_check").get();
      if (state !== "ok") throw new Error(`The copy is damaged: ${state}`);
    } finally {
      check.close();
    }
    return draft;
  } catch (error) {
    await fs.rm(draft, { force: true });
    throw error;
  }
}

const names = async () => fs.readdir(folder).catch(() => []);
const dailyCopies = async () => (await names()).filter((name) => DAILY.test(name)).sort().reverse();
const writtenAt = async (name) => (await fs.stat(path.join(folder, name)).catch(() => null))?.mtimeMs ?? 0;

// Does something once a day, whatever the number of calls. The oldest copies only go once the new one is there.
export async function dailyCopy() {
  const file = `jour-${today()}.db`;
  if ((await names()).includes(file)) return false;
  await fs.rename(await copy(), path.join(folder, file));
  for (const old of (await dailyCopies()).slice(KEPT)) await fs.rm(path.join(folder, old), { force: true });
  // Left by a site stopped in the middle of a copy
  for (const name of (await names()).filter((n) => DRAFT.test(n))) if (Date.now() - (await writtenAt(name)) > DAY) await fs.rm(path.join(folder, name), { force: true });
  return true;
}

// { last, kept, downloaded }: the latest daily copy, how many there are, and the last time the owner took one away
export async function backupState() {
  const [copies, row] = await Promise.all([dailyCopies(), get("SELECT value FROM settings WHERE key = 'backup_downloaded_at'")]);
  return { last: copies.length ? new Date(await writtenAt(copies[0])).toISOString() : null, kept: copies.length, downloaded: row?.value ?? null };
}

const explain = () => `Sauvegarde du site HelloRabat, ${new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeStyle: "short", timeZone: "Africa/Casablanca" }).format(new Date())}

Elle contient les coordonnées de vos clients : ne la donnez à personne.

hellorabat.db   les appartements, les prix, les réservations, les clients, l'équipe et les commissions
photos          les photos des appartements

Pour lire vos réservations dans Excel, utilisez plutôt « Exporter pour Excel » dans la gestion.

Pour remettre le site dans cet état, la personne qui s'en occupe doit :
1. arrêter l'application Node.js dans cPanel ;
2. dans le dossier des données (DATA_DIR), mettre de côté hellorabat.db, hellorabat.db-wal et hellorabat.db-shm ;
3. y copier le fichier hellorabat.db et le dossier photos de cette sauvegarde ;
4. démarrer l'application.
`.replace(/\n/g, "\r\n");

async function* contents(database) {
  yield ["LISEZ-MOI.txt", Buffer.from(`\ufeff${explain()}`)];
  yield ["hellorabat.db", database];
  for (const file of await listPhotos(dataDir)) {
    const photo = await readPhoto(dataDir, file);
    if (photo) yield [`photos/${file}`, photo];
  }
}

// A .zip written while it is sent, one file in memory at a time. Photos do not get smaller, so nothing is compressed.
export async function* zip(files) {
  const now = new Date();
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  const index = [];
  let offset = 0;
  for await (const [name, body] of files) {
    const label = Buffer.from(name);
    // The part that the header of the file and its line in the index have in common
    const about = Buffer.alloc(26);
    about.writeUInt16LE(20, 0);
    about.writeUInt16LE(0x0800, 2); // the name is in UTF-8
    about.writeUInt16LE(time, 6);
    about.writeUInt16LE(date, 8);
    about.writeUInt32LE(crc32(body), 10);
    about.writeUInt32LE(body.length, 14);
    about.writeUInt32LE(body.length, 18);
    about.writeUInt16LE(label.length, 22);
    const start = Buffer.concat([Buffer.from("PK\x03\x04", "latin1"), about, label]);
    const place = Buffer.alloc(14);
    place.writeUInt32LE(offset, 10);
    index.push(Buffer.concat([Buffer.from("PK\x01\x02\x14\x00", "latin1"), about, place, label]));
    yield start;
    yield body;
    offset += start.length + body.length;
  }
  const list = Buffer.concat(index);
  const end = Buffer.alloc(22);
  end.write("PK\x05\x06", 0, "latin1");
  end.writeUInt16LE(index.length, 8);
  end.writeUInt16LE(index.length, 10);
  end.writeUInt32LE(list.length, 12);
  end.writeUInt32LE(offset, 16);
  yield list;
  yield end;
}

// Everything the site needs to start again somewhere else, as it is now. `done` is called once all of it has been sent.
export async function fullBackup(done) {
  const draft = await copy();
  const database = await fs.readFile(draft).finally(() => fs.rm(draft, { force: true }));
  async function* send() {
    yield* zip(contents(database));
    await run("INSERT INTO settings (key, value) VALUES ('backup_downloaded_at', ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value", nowIso());
    await done?.();
  }
  return ReadableStream.from(send());
}
