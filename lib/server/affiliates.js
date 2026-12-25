import { newLink } from "./accounts";
import { log } from "./auth";
import { all, get, nowIso, run, tx } from "./db";
import { hashPassword, randomCode } from "./password";

// An affiliate is somebody of "users" with the role 'courtier', and a row in "affiliates" that holds their status.
// "users.active" is 1 only while that status is 'active': the rest of the site leaves inactive people out, so a code only works then.
export const statuses = { pending: "En attente", active: "Actif", refused: "Refusé", suspended: "Suspendu" };
const next = { pending: ["active", "refused"], active: ["suspended"], suspended: ["active"], refused: ["active"] };

const logStatus = (q, author, id, from, to) =>
  q.run("INSERT INTO affiliation_log (at, author, kind, user_id, old_value, new_value) VALUES (?, ?, 'status', ?, ?, ?)", nowIso(), author, id, from, to);

// The first name and three digits, easy to say on the phone
export async function newCode(name, q = { get }) {
  const base = name.normalize("NFD").replace(/[^A-Za-z ]/g, "").trim().split(" ")[0].toUpperCase().slice(0, 12) || "HR";
  for (;;) {
    const code = `${base}${randomCode(3, "23456789")}`;
    if (!(await q.get("SELECT id FROM users WHERE code = ?", code))) return code;
  }
}

// A RIB has 24 digits, an IBAN starts with its country. Gives null when it is neither, "" when there is none.
export function readBank(text) {
  const bank = text.replace(/[\s.-]/g, "").toUpperCase();
  return !bank || /^\d{24}$/.test(bank) || /^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(bank) ? bank : null;
}
export const showBank = (bank) => (/^\d{24}$/.test(bank) ? bank.replace(/^(.{3})(.{3})(.{16})/, "$1 $2 $3 ") : bank.replace(/(.{4})(?=.)/g, "$1 "));

// Returns { secret } to send, or { known } when the address already belongs to somebody, exactly like the guests' sign-up
export async function joinAffiliates({ name, email, phone, city, bank, password, lang }) {
  const hash = await hashPassword(password);
  const id = await tx(async (q) => {
    const old = await q.get("SELECT u.id, u.role, a.status, a.email_verified_at FROM users u LEFT JOIN affiliates a ON a.user_id = u.id WHERE u.email = ?", email);
    if (old) {
      if (old.role !== "courtier" || old.status !== "pending" || old.email_verified_at) return null;
      // Asked before but never confirmed: the latest form wins
      await q.run("UPDATE users SET name = ?, phone = ?, password = ? WHERE id = ?", name, phone, hash, old.id);
      await q.run("UPDATE affiliates SET city = ?, bank = ?, lang = ? WHERE user_id = ?", city, bank, lang, old.id);
      return old.id;
    }
    const { lastInsertRowid } = await q.run("INSERT INTO users (name, email, phone, role, password, active, created_at) VALUES (?, ?, ?, 'courtier', ?, 0, ?)", name, email, phone, hash, nowIso());
    await q.run("INSERT INTO affiliates (user_id, status, city, bank, lang, created_at) VALUES (?, 'pending', ?, ?, ?, ?)", lastInsertRowid, city, bank, lang, nowIso());
    await logStatus(q, name, lastInsertRowid, "", "pending");
    return lastInsertRowid;
  });
  return id ? { secret: await newLink("email", "affiliate", id) } : { known: true };
}

// The owner's decision. Gives a sentence when it is not possible.
export const setAffiliateStatus = (id, status, admin) =>
  tx(async (q) => {
    const person = await q.get("SELECT u.id, u.name, u.code, a.status FROM users u JOIN affiliates a ON a.user_id = u.id WHERE u.id = ? AND u.role = 'courtier'", Number(id) || 0);
    if (!person) return "Affilié introuvable.";
    if (!next[person.status].includes(status)) return `Ce compte est déjà : ${statuses[person.status].toLowerCase()}.`;
    const active = status === "active";
    await q.run("UPDATE affiliates SET status = ?, decided_at = ? WHERE user_id = ?", status, nowIso(), person.id);
    await q.run("UPDATE users SET active = ?, code = ? WHERE id = ?", active ? 1 : 0, person.code ?? (active ? await newCode(person.name, q) : null), person.id);
    await logStatus(q, admin.name, person.id, person.status, status);
    await log(admin, `Affilié ${person.name} : ${statuses[status].toLowerCase()}`, q);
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
export const saveOwnDetails = (me, { phone, city, bank }) =>
  tx(async (q) => {
    await q.run("UPDATE users SET phone = ? WHERE id = ?", phone, me.id);
    await q.run("UPDATE affiliates SET city = ?, bank = ? WHERE user_id = ?", city, bank, me.id);
    if (bank !== me.bank) await log(me, `RIB ${bank ? (me.bank ? "modifié" : "ajouté") : "retiré"} dans son espace affilié`, q);
  });

const listSql = `SELECT u.id, u.name, u.email, u.phone, u.code, u.rate_type, u.rate_value, a.status, a.city, a.bank, a.email_verified_at, a.created_at
  FROM users u JOIN affiliates a ON a.user_id = u.id WHERE u.role = 'courtier'`;

// Requests first, the oldest at the top
export const listAffiliates = () => all(`${listSql} ORDER BY a.status = 'pending' DESC, CASE WHEN a.status = 'pending' THEN a.created_at END, a.status = 'active' DESC, u.name`);
export const getAffiliate = (id) => get(`${listSql} AND u.id = ?`, Number(id) || 0);
export const statusLog = (id) => all("SELECT at, author, old_value, new_value FROM affiliation_log WHERE kind = 'status' AND user_id = ? ORDER BY id DESC", id);

// Requests waiting for the owner. The ones nobody confirmed by e-mail do not count.
export const waitingAffiliates = async () =>
  (await get("SELECT COUNT(*) AS n FROM affiliates a JOIN users u ON u.id = a.user_id WHERE u.role = 'courtier' AND a.status = 'pending' AND a.email_verified_at IS NOT NULL")).n;

export const vouchFor = (id) => run("UPDATE affiliates SET email_verified_at = COALESCE(email_verified_at, ?) WHERE user_id = ?", nowIso(), id);
