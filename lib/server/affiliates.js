import { log } from "./auth";
import { all, get, nowIso, run, tx } from "./db";
import { checkPassword, hashPassword, linkCode } from "./password";
import { phoneKey } from "./settings";

// An affiliate is somebody of "users" with the role 'courtier', and a row in "affiliates" that holds their status.
// "users.active" is 1 only while that status is 'active': the rest of the site leaves inactive people out, so a code only works then.
// Whoever signs up is active at once. "pending" and "refused" date from the time when the owner answered every request.
// "removed" is only ever written in the journal.
export const statuses = { pending: "En attente", active: "Actif", refused: "Refusé", suspended: "Suspendu", removed: "Supprimé" };
const next = { pending: "active", active: "suspended", suspended: "active", refused: "active" };

const logStatus = (q, author, id, from, to) =>
  q.run("INSERT INTO affiliation_log (at, author, kind, user_id, old_value, new_value) VALUES (?, ?, 'status', ?, ?, ?)", nowIso(), author, id, from, to);

export async function newCode(name, q = { get }) {
  for (;;) {
    const code = linkCode(name);
    if (!(await q.get("SELECT id FROM users WHERE code = ?", code))) return code;
  }
}

// One account per phone number, however it is written. `id` is the person who may keep theirs.
export async function phoneTaken(q, phone, id = 0) {
  const key = phoneKey(phone);
  return Boolean(key) && (await q.all("SELECT phone FROM users WHERE id <> ? AND phone <> ''", id)).some((u) => phoneKey(u.phone) === key);
}

// A RIB has 24 digits, an IBAN starts with its country. Gives null when it is neither, "" when there is none.
export function readBank(text) {
  const bank = text.replace(/[\s.-]/g, "").toUpperCase();
  return !bank || /^\d{24}$/.test(bank) || /^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(bank) ? bank : null;
}
export const showBank = (bank) => (/^\d{24}$/.test(bank) ? bank.replace(/^(.{3})(.{3})(.{16})/, "$1 $2 $3 ") : bank.replace(/(.{4})(?=.)/g, "$1 "));

// Opens the account at once, with its link. Gives { id }, or { error }, a key of the dictionary.
// A guest may become an affiliate with the same address, if it is really them: logged in as `guest`, or with the password of that account.
// Then `client` is their account as a guest, and the address is already confirmed.
export async function joinAffiliates({ name, email, phone, password, lang, guest = null }) {
  const client = await get("SELECT id, password FROM clients WHERE email = ? AND email_verified_at IS NOT NULL", email);
  if (client && guest?.id !== client.id && !(await checkPassword(password, client.password))) return { error: "guest" };
  const hash = await hashPassword(password);
  return tx(async (q) => {
    if (await q.get("SELECT 1 FROM users WHERE email = ?", email)) return { error: "known" };
    if (await phoneTaken(q, phone)) return { error: "phoneKnown" };
    const now = nowIso();
    const { lastInsertRowid: id } = await q.run("INSERT INTO users (name, email, phone, role, password, code, created_at) VALUES (?, ?, ?, 'courtier', ?, ?, ?)", name, email, phone, hash, await newCode(name, q), now);
    await q.run("INSERT INTO affiliates (user_id, status, lang, email_verified_at, terms_at, decided_at, created_at) VALUES (?1, 'active', ?2, ?3, ?4, ?4, ?4)", id, lang, client ? now : null, now);
    await logStatus(q, name, id, "", "active");
    await log(null, `Affilié ${name} inscrit`, q);
    return { id, client: client?.id ?? null };
  });
}

// The owner suspends an affiliate, or lets them back in. Gives a sentence when it is not possible.
export const setAffiliateStatus = (id, status, admin) =>
  tx(async (q) => {
    const person = await q.get("SELECT u.id, u.name, u.code, a.status FROM users u JOIN affiliates a ON a.user_id = u.id WHERE u.id = ? AND u.role = 'courtier'", Number(id) || 0);
    if (!person) return "Affilié introuvable.";
    if (next[person.status] !== status) return `Ce compte est déjà : ${statuses[person.status].toLowerCase()}.`;
    const active = status === "active";
    await q.run("UPDATE affiliates SET status = ?, decided_at = ? WHERE user_id = ?", status, nowIso(), person.id);
    await q.run("UPDATE users SET active = ?, code = ? WHERE id = ?", active ? 1 : 0, person.code ?? (active ? await newCode(person.name, q) : null), person.id);
    await logStatus(q, admin.name, person.id, person.status, status);
    await log(admin, `Affilié ${person.name} : ${statuses[status].toLowerCase()}`, q);
    return null;
  });

// The owner removes somebody who is not active: their access, address, phone number, city and RIB are erased for good.
// Only the name stays, because the bookings, the payments and the journal still have to say who it was.
// Without a row in "affiliates" they are in no list any more, and may sign up again like anybody else. Gives a sentence when it is not possible.
export const removeAffiliate = (id, admin) =>
  tx(async (q) => {
    const person = await q.get("SELECT u.id, u.name, a.status FROM users u JOIN affiliates a ON a.user_id = u.id WHERE u.id = ? AND u.role = 'courtier'", Number(id) || 0);
    if (!person) return "Affilié introuvable.";
    if (person.status === "active") return "Suspendez d’abord ce compte.";
    for (const table of ["affiliates", "sessions", "account_tokens"]) await q.run(`DELETE FROM ${table} WHERE user_id = ?`, person.id);
    await q.run("UPDATE mails SET recipient = '', message = '', next_try_at = NULL WHERE user_id = ?", person.id);
    await q.run("UPDATE users SET email = NULL, phone = '', password = NULL, active = 0 WHERE id = ?", person.id);
    await logStatus(q, admin.name, person.id, person.status, "removed");
    await log(admin, `Affilié ${person.name} supprimé`, q);
    return null;
  });

// What the owner types about an affiliate, inside their transaction. `joins`: added by the owner, or moved from the team.
// `vouched`: the owner gave the address, so nobody has to confirm it. A null city or bank keeps the one already there.
export async function keepAffiliate(q, id, { city, bank, active, joins, vouched }, admin) {
  const [now, status] = [nowIso(), active ? "active" : "suspended"];
  await q.run(
    `INSERT INTO affiliates (user_id, status, city, bank, email_verified_at, decided_at, created_at) VALUES (?1, ?2, COALESCE(?3, ''), COALESCE(?4, ''), ?5, ?5, ?5)
     ON CONFLICT (user_id) DO UPDATE SET city = COALESCE(?3, city), bank = COALESCE(?4, bank), status = CASE WHEN ?6 THEN ?2 ELSE status END, email_verified_at = CASE WHEN ?7 THEN ?5 ELSE email_verified_at END`,
    id, status, city, bank, now, joins ? 1 : 0, vouched ? 1 : 0,
  );
  if (joins) await logStatus(q, admin.name, id, "", status);
}

// What an affiliate may change about themself. The owner sees that the RIB changed, the number itself is never written in a log.
// Gives a key of the dictionary when somebody else has this phone number.
export const saveOwnDetails = (me, { phone, city, bank }) =>
  tx(async (q) => {
    if (phoneKey(phone) !== phoneKey(me.phone) && (await phoneTaken(q, phone, me.id))) return "phoneKnown";
    await q.run("UPDATE users SET phone = ? WHERE id = ?", phone, me.id);
    await q.run("UPDATE affiliates SET city = ?, bank = ? WHERE user_id = ?", city, bank, me.id);
    if (bank !== me.bank) await log(me, `RIB ${bank ? (me.bank ? "modifié" : "ajouté") : "retiré"} dans son espace affilié`, q);
    return null;
  });

const listSql = `SELECT u.id, u.name, u.email, u.phone, u.code, a.status, a.city, a.bank, a.terms_at, a.created_at
  FROM users u JOIN affiliates a ON a.user_id = u.id WHERE u.role = 'courtier'`;

export const listAffiliates = () => all(`${listSql} ORDER BY a.status = 'active' DESC, u.name`);
export const getAffiliate = (id) => get(`${listSql} AND u.id = ?`, Number(id) || 0);
export const statusLog = (id) => all("SELECT at, author, old_value, new_value FROM affiliation_log WHERE kind = 'status' AND user_id = ? ORDER BY id DESC", id);

export const vouchFor = (id) => run("UPDATE affiliates SET email_verified_at = COALESCE(email_verified_at, ?) WHERE user_id = ?", nowIso(), id);
