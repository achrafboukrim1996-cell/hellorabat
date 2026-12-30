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
  // Known rates, so the site under test asks nobody
  const db = new DatabaseSync(path.join(dir, "hellorabat.db"));
  db.prepare("INSERT INTO settings VALUES ('rates', ?)").run(JSON.stringify({ EUR: 90699, USD: 97135, at: Date.now() }));
  db.close();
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
  "/gestion": ["admin", "carim", "aya"],
  "/gestion/reservations": ["admin", "carim"],
  "/gestion/reservations/nouvelle": ["admin", "carim"],
  "/gestion/planning": ["admin", "carim", "aya"],
  "/gestion/taches": ["admin", "aya"],
  "/gestion/appartements": ["admin"],
  [`/gestion/appartements/${flats.agdal}`]: ["admin"],
  "/gestion/commissions": ["admin", "carim"],
  [`/gestion/commissions/${people.carim}`]: ["admin"],
  "/gestion/commissions/taux": ["admin"],
  "/gestion/commissions/classement": ["admin"],
  "/gestion/commissions/journal": ["admin"],
  "/gestion/affilies": ["admin"],
  "/gestion/affilies/nouveau": ["admin"],
  [`/gestion/affilies/${people.omar}`]: ["admin"],
  "/gestion/aide": ["admin", "carim", "aya"],
  "/gestion/compte": ["admin", "carim", "aya"],
  "/gestion/equipe": ["admin"],
  [`/gestion/equipe/${people.admin}`]: ["admin"],
  "/gestion/messages": ["admin", "carim"],
  "/gestion/historique": ["admin"],
  "/gestion/reglages": ["admin"],
};

test("pages publiques ouvertes à tous, dans les quatre langues", async () => {
  for (const lang of ["", "/en", "/es", "/ar"]) {
    await Promise.all(["", "/appartements", "/appartements/test-agdal", "/services", "/galerie", "/contact", "/confidentialite", "/devenir-affilie", "/conditions-affilies"].map(async (page) => assert.equal((await open(lang + page || "/")).status, 200, lang + page)));
  }
});

test("« Devenir affilié » est dans le menu et le pied de page pour les visiteurs, pas pour qui l’est déjà ni pour l’équipe", async () => {
  const links = async (page, cookie) => (await (await open(page, cookie)).text()).replace(/<script.*?<\/script>/gs, "").match(/href="(?:\/ar)?\/devenir-affilie"/g)?.length ?? 0;
  assert.ok((await links("/")) >= 2);
  assert.ok((await links("/ar/contact")) >= 2);
  assert.ok((await links("/", guest())) >= 2, "un client peut le devenir");
  assert.deepEqual([await links("/", session(people.omar)), await links("/", session(people.admin))], [0, 0]);
});

test("conditions d’affiliation : le taux et la durée d’aujourd’hui, pas ceux du code", async () => {
  const db = new DatabaseSync(path.join(dir, "hellorabat.db"), { timeout: 5000 });
  const read = async (page) => (await (await open(page)).text()).replace(/<!-- -->/g, "").replace(/[\u00a0\u202f]/g, " ");
  const [fr, en] = [await read("/conditions-affilies"), await read("/en/conditions-affilies")];
  assert.ok(fr.includes("nouvel affilié : 15 %") && fr.includes("30 jours"));
  assert.ok(en.includes("new affiliate: 15%") && en.includes("30 days"));
  db.exec("UPDATE commission_rates SET rate_value = 1250 WHERE user_id IS NULL AND apartment_id IS NULL");
  assert.ok((await read("/conditions-affilies")).includes("nouvel affilié : 12,5 %"));
  db.exec("UPDATE commission_rates SET rate_value = 1500 WHERE user_id IS NULL AND apartment_id IS NULL");
  db.close();
});

test("rien n’envoie vers Airbnb, même un appartement sans prix qui y a une annonce", async () => {
  const db = new DatabaseSync(path.join(dir, "hellorabat.db"), { timeout: 5000 });
  db.prepare("UPDATE apartments SET airbnb_id = '123456789' WHERE id = ?").run(flats.sansPrix);
  db.close();
  for (const lang of ["", "/en", "/es", "/ar"]) {
    for (const page of ["", "/appartements", "/appartements/test-sans-prix", "/appartements/test-agdal", "/services", "/contact"]) assert.doesNotMatch(await (await open(lang + page || "/")).text(), /airbnb/i, lang + page);
  }
});

test("demander un prix : l’appartement, les dates et les voyageurs sont déjà écrits", async () => {
  const html = await (await open("/contact?appartement=test-sans-prix&arrivee=2030-05-10&depart=2030-05-13&voyageurs=2")).text();
  assert.match(html, /Test Sans Prix\n10.13 mai 2030\nVoyageurs\u00a0: 2/);
  assert.match(html, /wa\.me\/212615770179\?text=Test%20Sans%20Prix%0A10/);
});

test("prix : la monnaie du pays, puis celle que le visiteur choisit, et toujours le prix exact en dirhams avant de réserver", async () => {
  const see = async (url, ip, cookie = "") => (await (await fetch(base + url, { headers: { "x-real-ip": "8.8.4.4", "x-forwarded-for": `8.8.8.8, ${ip}`, cookie } })).text()).replace(/<script.*?<\/script>|<!-- -->/gs, "");
  // The visitor invents the first two addresses above, only the last one comes from the server
  const [morocco, france, america] = ["105.158.0.1", "90.0.0.1", "8.8.8.8"];
  assert.match(await see("/appartements", morocco), /À partir de 600\u00a0DH/);
  assert.match(await see("/appartements", france), /À partir de 54\u00a0€/);
  assert.match(await see("/en/appartements", america), /From \$58/);
  assert.match(await see("/ar/appartements", france), /54\u00a0€/);
  assert.match(await see("/appartements", france, "hellorabat-devise=MAD"), /À partir de 600\u00a0DH/);
  assert.match(await see("/appartements", morocco, "hellorabat-devise=USD"), /À partir de 58\u00a0\$/);
  // The highest price is typed in the currency on screen: 60 euros keep the flat at 600 dirhams, 60 dirhams do not
  assert.match(await see("/appartements?prix=60", france), /flat-name"><a[^>]*>Test Agdal/);
  assert.doesNotMatch(await see("/appartements?prix=60", morocco), /flat-name"><a[^>]*>Test Agdal/);

  const stay = "/reserver/test-agdal?arrivee=2030-05-13&depart=2030-05-16&voyageurs=2"; // three week nights, and the cleaning
  const abroad = await see(stay, france);
  assert.match(abroad, /Total\u00a0: 1\u00a0950\u00a0DH \(≈ 177\u00a0€\)/);
  assert.match(abroad, /name="total" value="1950"/, "la réservation part en dirhams");
  assert.doesNotMatch(await see(stay, morocco), /≈/);
});

const files = ["/gestion/export/commissions", "/gestion/export/commissions?vue=classement", "/gestion/export/commissions?vue=journal"];

test("sans connexion, la gestion est fermée", async () => {
  for (const page of [...Object.keys(pages), ...files, "/gestion/export/reservations", `/gestion/export/commissions/${people.carim}`]) assert.ok(await refused(await open(page)), page);
  assert.ok(await refused(await open("/gestion", "hellorabat-session=invente")), "session inventée");
});

for (const who of Object.keys(people)) {
  test(`gestion : ${who} n’ouvre que ses pages`, async () => {
    const cookie = session(people[who]);
    for (const [page, allowed] of Object.entries(pages)) assert.equal(!(await refused(await open(page, cookie))), allowed.includes(who), page);
  });
}

test("fichiers de tout le monde : le propriétaire seulement", async () => {
  for (const file of files) {
    const mine = await open(file, session(people.admin));
    assert.deepEqual([mine.status, mine.headers.get("content-type"), mine.headers.get("cache-control")], [200, "text/csv; charset=utf-8", "no-store"], file);
    for (const who of ["carim", "aya", "omar"]) assert.ok(await refused(await open(file, session(people[who]))), `${who} ${file}`);
    assert.ok(await refused(await open(file, guest())), file);
  }
});

test("sauvegarde du site : le propriétaire seulement", async () => {
  const mine = await open("/gestion/export/sauvegarde", session(people.admin));
  assert.deepEqual([mine.status, mine.headers.get("content-type"), mine.headers.get("cache-control")], [200, "application/zip", "no-store"]);
  const file = Buffer.from(await mine.arrayBuffer());
  assert.equal(file.toString("latin1", 0, 4), "PK\x03\x04");
  assert.ok(file.includes("SQLite format 3"));
  for (const who of ["carim", "aya", "omar"]) assert.ok(await refused(await open("/gestion/export/sauvegarde", session(people[who]))), who);
  for (const cookie of ["", guest(), "hellorabat-session=invente"]) assert.ok(await refused(await open("/gestion/export/sauvegarde", cookie)), cookie);
  assert.equal((await open("/sauvegardes")).status, 404);
});

test("confidentialité : le lien est sous chaque formulaire, et la page montre ce que le propriétaire a écrit", async () => {
  for (const [lang, title] of [["", "Confidentialité"], ["/en", "Privacy"], ["/es", "Privacidad"], ["/ar", "الخصوصية"]]) {
    for (const page of ["/contact", "/reserver/test-agdal?arrivee=2030-05-13&depart=2030-05-16&voyageurs=2"]) assert.match((await (await open(lang + page)).text()).replaceAll("<!-- -->", ""), new RegExp(`form-privacy">[^<]+<a[^>]*href="${lang}/confidentialite"[^>]*>${title}</a>`), lang + page);
  }
  const db = new DatabaseSync(path.join(dir, "hellorabat.db"), { timeout: 5000 });
  const read = async (page) => (await (await open(page)).text()).replace(/<script.*?<\/script>/gs, "");
  const before = await read("/confidentialite");
  assert.match(before, /<bdi>HelloRabat<\/bdi>/);
  assert.doesNotMatch(before, /Déclaration à la CNDP|<dt>Adresse<\/dt>/, "ce qui est vide n’apparaît pas");
  assert.match(before, /\(30 jours\)/);
  const save = db.prepare("INSERT INTO settings VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value");
  for (const [key, value] of [["legal_name", "Société <b>Essai</b>"], ["legal_address", "1, rue du Test, Rabat"], ["legal_notice", "D-TEST-1"], ["referral_days", "7"]]) save.run(key, value);
  const after = await read("/confidentialite");
  for (const text of ["Société &lt;b&gt;Essai&lt;/b&gt;", "1, rue du Test, Rabat", "D-TEST-1", "(7 jours)"]) assert.ok(after.includes(text), text);
  db.exec("DELETE FROM settings WHERE key LIKE 'legal_%' OR key = 'referral_days'");
  db.close();
});

const setStatus = (status) => {
  const db = new DatabaseSync(path.join(dir, "hellorabat.db"), { timeout: 5000 });
  db.prepare("UPDATE affiliates SET status = ? WHERE user_id = ?").run(status, people.omar);
  db.prepare("UPDATE users SET active = ? WHERE id = ?").run(status === "active" ? 1 : 0, people.omar);
  db.close();
};

test("un affilié actif : son espace et son relevé, rien de la gestion", async () => {
  const cookie = session(people.omar);
  for (const lang of ["", "/en", "/es", "/ar"]) {
    const mine = await open(`${lang}/affilie`, cookie);
    assert.equal(mine.status, 200);
    assert.match(await mine.text(), /OMAR333/);
  }
  const statement = await open("/affilie/releve", cookie);
  assert.match(await statement.text(), /Omar Courtier/);
  const pdf = await open(`/affilie/releve?format=pdf&id=${people.carim}`, cookie);
  assert.equal(pdf.headers.get("content-type"), "application/pdf");
  assert.match(pdf.headers.get("content-disposition"), /omar-courtier/, "toujours le sien");
  const qr = await open("/affilie/qr", cookie);
  assert.deepEqual([qr.status, qr.headers.get("content-type"), qr.headers.get("cache-control")], [200, "image/png", "no-store"]);
  assert.equal(Buffer.from(await qr.arrayBuffer()).toString("latin1", 1, 4), "PNG");
  for (const page of ["/gestion/export/reservations", `/gestion/export/commissions/${people.omar}`, `/gestion/export/commissions/${people.omar}?format=pdf`, `/gestion/export/commissions/${people.carim}`]) assert.ok(await refused(await open(page, cookie)), page);
  const upload = await fetch(`${base}/api/gestion/photos?appartement=${flats.agdal}`, { method: "POST", body: "x", headers: { cookie, origin: base } });
  assert.equal(upload.status, 403);
});

test("relevés de la gestion : le propriétaire ouvre tout, un commercial seulement le sien", async () => {
  const file = async (who, id) => (await open(`/gestion/export/commissions/${id}?format=pdf`, session(people[who]))).status;
  assert.deepEqual([await file("admin", people.omar), await file("admin", people.carim), await file("carim", people.carim)], [200, 200, 200]);
  assert.deepEqual([await file("carim", people.omar), await file("admin", people.aya), await file("admin", 999)], [403, 404, 404]);
});

test("refusé ou suspendu : un message, aucun tableau de bord", async () => {
  const cookie = session(people.omar);
  const messages = { refused: "pas été acceptée", suspended: "est suspendu" };
  for (const [status, message] of Object.entries(messages)) {
    setStatus(status);
    const html = await (await open("/affilie", cookie)).text();
    assert.ok(html.includes(message), status);
    for (const secret of ["OMAR333", "Vos informations", "Votre taux", "/r/"]) assert.ok(!html.includes(secret), `${status} : ${secret}`);
    for (const file of ["/affilie/releve", "/affilie/releve?format=pdf", "/affilie/qr"]) assert.equal((await open(file, cookie)).headers.get("location"), "/affilie", status);
    assert.ok(await refused(await open("/gestion", cookie)), status);
    assert.equal((await open("/r/omar333")).headers.get("set-cookie"), null, "son lien ne compte plus");
  }
  setStatus("active");
});

test("l’espace affilié est fermé aux autres", async () => {
  for (const [who, cookie] of [["personne", ""], ["un client", guest()], ["le propriétaire", session(people.admin)], ["un commercial", session(people.carim)]]) {
    for (const page of ["/affilie", "/ar/affilie", "/affilie/releve", "/affilie/releve?format=pdf", "/affilie/qr"]) assert.ok(await refused(await open(page, cookie)), `${who} ${page}`);
  }
});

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
  const team = "/connexion?espace=equipe";
  assert.equal(await to("/gestion/connexion"), team);
  assert.equal(await to("/gestion"), team);
  assert.equal(await to("/connexion", session(people.admin)), "/gestion");
  assert.equal(await to("/connexion", guest()), "/mon-compte");
  assert.equal(await to("/ar/connexion", guest()), "/ar/mon-compte");
  assert.equal(await to("/connexion", session(people.omar)), "/affilie");
  assert.equal(await to("/es/devenir-affilie", session(people.omar)), "/es/affilie");
  assert.equal(await to(`/gestion/equipe/${people.omar}`, session(people.admin)), `/gestion/affilies/${people.omar}`);
  for (const lang of ["", "/en", "/es", "/ar"]) for (const page of ["/connexion", "/inscription", "/mot-de-passe", "/confirmer?jeton=faux", "/mot-de-passe?jeton=faux"]) assert.equal((await open(lang + page)).status, 200, lang + page);
});

test("« Espace équipe » ouvre toujours la connexion de l’équipe, jamais l’espace d’un affilié ou d’un client", async () => {
  const see = async (cookie) => {
    const door = await open("/gestion", cookie);
    assert.equal(door.headers.get("location"), "/connexion?espace=equipe");
    const page = await open(door.headers.get("location"), cookie);
    assert.equal(page.status, 200);
    return (await page.text()).replace(/<script.*?<\/script>|<!-- -->/gs, "");
  };
  const [nobody, omar, sara] = [await see(""), await see(session(people.omar)), await see(guest())];
  for (const html of [nobody, omar, sara]) assert.match(html, /<h1[^>]*>Espace équipe<\/h1>.*name="space" value="team".*name="password"/s);
  assert.match(nobody, /Réservé à l’équipe/);
  for (const html of [omar, sara]) assert.match(html, /déjà connecté avec un autre compte/);
  assert.equal((await open("/connexion?espace=equipe", session(people.admin))).headers.get("location"), "/gestion");
  for (const lang of ["/en", "/es", "/ar"]) assert.equal((await open(`${lang}/connexion?espace=equipe`, session(people.omar))).status, 200, lang);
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

// Follows an affiliate's link as a browser does, until the page
async function follow(url, cookie = "", agent = "Mozilla/5.0") {
  const kept = [];
  for (let i = 0; i < 5; i++) {
    const res = await fetch(new URL(url, base), { redirect: "manual", headers: { cookie, "user-agent": agent } });
    kept.push(...res.headers.getSetCookie());
    if (res.status !== 307) return { status: res.status, url, kept: kept.join("\n") };
    url = res.headers.get("location").replace(base, "");
  }
  throw new Error("Trop de redirections");
}

test("?ref=CODE : sur toutes les pages, l’adresse redevient normale", async () => {
  for (const [from, to] of [
    ["/?ref=OMAR333", "/"],
    ["/ar?ref=omar333", "/ar"],
    ["/en/appartements?ref=OMAR333", "/en/appartements"],
    ["/appartements/test-agdal?arrivee=2028-05-01&ref=OMAR333&depart=2028-05-04&voyageurs=2", "/appartements/test-agdal?arrivee=2028-05-01&depart=2028-05-04&voyageurs=2"],
  ]) {
    const { status, url, kept } = await follow(from);
    assert.deepEqual([status, url], [200, to], from);
    assert.match(kept, /hellorabat-apporteur=OMAR333;.*Max-Age=2592000/i, from);
  }
});

test("?ref= inconnu ou piégé : la page s’ouvre, rien n’est retenu, on ne sort jamais du site", async () => {
  for (const url of ["/?ref=INCONNU", "/?ref=", "/?ref=%27%20OR%201%3D1", "/contact?ref=a/b"]) {
    const { status, kept } = await follow(url);
    assert.deepEqual([status, kept], [200, ""], url);
  }
  for (const to of ["//ailleurs.test", "/.//ailleurs.test", "https://ailleurs.test/x", "/\\ailleurs.test", "javascript:alert(1)", "//", "http://["]) {
    const location = (await open(`/r/OMAR333?vers=${encodeURIComponent(to)}`)).headers.get("location");
    assert.match(location, /^\/(?![\/\\])/, to);
    assert.equal(new URL(location, base).origin, base, to);
  }
});

test("clics comptés, sauf les aperçus de message, et durée réglée par le propriétaire", async () => {
  const db = new DatabaseSync(path.join(dir, "hellorabat.db"), { timeout: 5000 });
  const clicks = () => db.prepare("SELECT COALESCE(SUM(clicks), 0) AS n FROM affiliate_clicks WHERE user_id = ?").get(people.carim).n;
  const before = clicks();
  await follow("/?ref=CARIM222");
  assert.equal(clicks(), before + 1);
  await follow("/?ref=CARIM222", "hellorabat-clic=CARIM222");
  for (const robot of ["WhatsApp/2.23.20.0", "facebookexternalhit/1.1", "TelegramBot (like TwitterBot)", "Googlebot/2.1"]) await follow("/?ref=CARIM222", "", robot);
  assert.equal(clicks(), before + 1);
  db.prepare("INSERT INTO settings VALUES ('referral_days', '7')").run();
  assert.match((await follow("/?ref=CARIM222")).kept, /hellorabat-apporteur=CARIM222;.*Max-Age=604800/i);
  db.prepare("DELETE FROM settings WHERE key = 'referral_days'").run();
  db.close();
});
