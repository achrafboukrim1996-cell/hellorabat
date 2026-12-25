// Starts the built site on a throwaway database and checks who can open what, by asking the server directly.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { before, test } from "node:test";
import { beforeCleanup, flats, people, root, useTestDatabase } from "./setup.mjs";

if (!fs.existsSync(path.join(root, ".next", "BUILD_ID"))) throw new Error("Lancez d’abord : npm run build");

const dir = await useTestDatabase();
const port = await new Promise((resolve) => {
  const probe = net.createServer().listen(0, () => {
    const { port: free } = probe.address();
    probe.close(() => resolve(free));
  });
});
const base = `http://localhost:${port}`;
let server;

before(async () => {
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", port], { cwd: root, env: { ...process.env, DATA_DIR: dir, NEXT_TELEMETRY_DISABLED: "1" }, stdio: "ignore" });
  for (let i = 0; i < 80; i++) {
    if ((await fetch(base).catch(() => null))?.ok) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("Le site ne démarre pas");
});
beforeCleanup(async () => {
  server.kill();
  await new Promise((resolve) => (server.exitCode === null ? server.once("exit", resolve) : resolve()));
});

function session(id, table = "sessions") {
  const token = randomBytes(32).toString("base64url");
  const db = new DatabaseSync(path.join(dir, "hellorabat.db"), { timeout: 5000 });
  if (table === "client_sessions") db.prepare("INSERT INTO clients (id, name, email, password, email_verified_at, created_at) VALUES (?, 'Sara Cliente', 'sara@test.local', 'x', '2026-01-01', '2026-01-01') ON CONFLICT DO NOTHING").run(id);
  db.prepare(`INSERT INTO ${table} VALUES (?, ?, '2999-01-01')`).run(createHash("sha256").update(token).digest("hex"), id);
  db.close();
  return `hellorabat-session=${token}`;
}
const guest = () => session(people.admin, "client_sessions"); // a guest whose number is the administrator's
const open = (url, cookie = "") => fetch(base + url, { redirect: "manual", headers: { cookie } });
// Next answers a refused page either with a redirect, or with a page that sends the visitor elsewhere
async function refused(res) {
  if ([307, 303, 403, 404].includes(res.status)) return true;
  return /NEXT_REDIRECT|http-equiv="refresh"/.test(await res.text());
}

const pages = {
  "/gestion": ["admin", "carim", "omar", "aya"],
  "/gestion/reservations": ["admin", "carim"],
  "/gestion/reservations/nouvelle": ["admin", "carim"],
  "/gestion/planning": ["admin", "carim", "aya"],
  "/gestion/taches": ["admin", "aya"],
  "/gestion/appartements": ["admin"],
  [`/gestion/appartements/${flats.agdal}`]: ["admin"],
  "/gestion/commissions": ["admin", "carim", "omar"],
  [`/gestion/commissions/${people.carim}`]: ["admin"],
  "/gestion/equipe": ["admin"],
  [`/gestion/equipe/${people.admin}`]: ["admin"],
  "/gestion/messages": ["admin", "carim"],
  "/gestion/historique": ["admin"],
  "/gestion/reglages": ["admin"],
};

test("pages publiques ouvertes à tous, dans les quatre langues", async () => {
  for (const lang of ["", "/en", "/es", "/ar"]) {
    await Promise.all(["", "/appartements", "/appartements/test-agdal", "/services", "/galerie", "/contact"].map(async (page) => assert.equal((await open(lang + page || "/")).status, 200, lang + page)));
  }
});

test("sans connexion, la gestion est fermée", async () => {
  for (const page of [...Object.keys(pages), "/gestion/export/reservations", `/gestion/export/commissions/${people.carim}`]) assert.ok(await refused(await open(page)), page);
  assert.ok(await refused(await open("/gestion", "hellorabat-session=invente")), "session inventée");
});

for (const who of Object.keys(people)) {
  test(`gestion : ${who} n’ouvre que ses pages`, async () => {
    const cookie = session(people[who]);
    for (const [page, allowed] of Object.entries(pages)) assert.equal(!(await refused(await open(page, cookie))), allowed.includes(who), page);
  });
}

test("un client n’ouvre rien de la gestion, ni page ni export ni envoi de photo", async () => {
  const cookie = guest();
  for (const page of [...Object.keys(pages), "/gestion/export/reservations", `/gestion/export/commissions/${people.carim}`]) assert.ok(await refused(await open(page, cookie)), page);
  const upload = await fetch(`${base}/api/gestion/photos?appartement=${flats.agdal}`, { method: "POST", body: "x", headers: { cookie, origin: base } });
  assert.equal(upload.status, 403);
});

test("mon compte : ouvert au client seulement", async () => {
  for (const lang of ["", "/en", "/es", "/ar"]) {
    const mine = await open(`${lang}/mon-compte`, guest());
    assert.equal(mine.status, 200);
    assert.match(await mine.text(), /sara@test\.local/);
    assert.ok(await refused(await open(`${lang}/mon-compte`)), "sans connexion");
    assert.ok(await refused(await open(`${lang}/mon-compte`, session(people.admin))), "avec un compte de l’équipe");
  }
});

test("une seule page de connexion, chacun est renvoyé vers son espace", async () => {
  const to = async (url, cookie) => (await open(url, cookie)).headers.get("location");
  assert.equal(await to("/gestion/connexion"), "/connexion");
  assert.equal(await to("/gestion"), "/connexion");
  assert.equal(await to("/connexion", session(people.admin)), "/gestion");
  assert.equal(await to("/connexion", guest()), "/mon-compte");
  assert.equal(await to("/ar/connexion", guest()), "/ar/mon-compte");
  for (const lang of ["", "/en", "/es", "/ar"]) for (const page of ["/connexion", "/inscription", "/mot-de-passe", "/confirmer?jeton=faux", "/mot-de-passe?jeton=faux"]) assert.equal((await open(lang + page)).status, 200, lang + page);
});

test("les pages de compte ne laissent pas fuir leur adresse et restent hors des moteurs", async () => {
  for (const page of ["/confirmer?jeton=x", "/ar/mot-de-passe?jeton=x"]) {
    const res = await open(page);
    assert.equal(res.headers.get("referrer-policy"), "no-referrer");
    assert.match(await res.text(), /name="robots" content="noindex, nofollow"/);
  }
});

test("relevé d’un autre refusé, le sien accepté", async () => {
  assert.equal((await open(`/gestion/export/commissions/${people.omar}`, session(people.carim))).status, 403);
  assert.equal((await open(`/gestion/export/commissions/${people.carim}`, session(people.carim))).status, 200);
});

test("accès coupé : la session ne sert plus", async () => {
  const cookie = session(people.aya);
  const db = new DatabaseSync(path.join(dir, "hellorabat.db"), { timeout: 5000 });
  db.prepare("UPDATE users SET active = 0 WHERE id = ?").run(people.aya);
  assert.ok(await refused(await open("/gestion", cookie)));
  db.prepare("UPDATE users SET active = 1 WHERE id = ?").run(people.aya);
  db.close();
});

test("lien d’un apporteur : code retenu 30 jours, code inconnu ignoré", async () => {
  const known = await open("/r/carim222/test-agdal");
  assert.equal(known.status, 307);
  assert.equal(known.headers.get("location"), "/appartements/test-agdal");
  assert.match(known.headers.get("set-cookie"), /hellorabat-apporteur=CARIM222;.*Max-Age=2592000.*HttpOnly/i);
  assert.equal((await open("/r/INCONNU")).headers.get("set-cookie"), null);
});
