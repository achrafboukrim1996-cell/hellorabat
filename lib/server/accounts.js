import { randomBytes } from "node:crypto";
import { get, nowIso, run, tx } from "./db";
import { checkPassword, fingerprint, hashPassword } from "./password";

// Guest accounts, and the links sent by e-mail to guests and team alike.
// "who" says where an account lives: "user" for the team, "client" for the guests.
// An address may exist on both sides (somebody who booked, then joined the team): the team comes first.
export const MIN_PASSWORD = 10;
const HOURS = { email: 48, password: 1 };
const table = { user: "users", client: "clients" };
const column = { user: "user_id", client: "client_id" };

export const emailOk = (email) => /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]{2,}$/.test(email);

// A new link replaces the previous one of the same kind
export async function newLink(kind, who, id) {
  const secret = randomBytes(32).toString("base64url");
  await tx(async (q) => {
    await q.run(`DELETE FROM account_tokens WHERE expires_at < ? OR (kind = ? AND ${column[who]} = ?)`, nowIso(), kind, id);
    await q.run(`INSERT INTO account_tokens (token, kind, ${column[who]}, expires_at) VALUES (?, ?, ?, ?)`, fingerprint(secret), kind, id, new Date(Date.now() + HOURS[kind] * 3600000).toISOString());
  });
  return secret;
}

const linkSql = `SELECT t.user_id, t.client_id, c.password AS client_password FROM account_tokens t LEFT JOIN users u ON u.id = t.user_id LEFT JOIN clients c ON c.id = t.client_id
  WHERE t.token = ? AND t.kind = ? AND t.expires_at > ? AND COALESCE(u.active, c.active) = 1`;

export const readLink = async (kind, secret) => (typeof secret === "string" && secret ? get(linkSql, fingerprint(secret), kind, nowIso()) : undefined);

// Returns { secret } to send to a new guest, or { known } when the address already has an account.
// The page answers the same thing in both cases, so nobody can find out who has an account.
export async function signUp({ name, email, phone, password, lang }) {
  const hash = await hashPassword(password);
  const id = await tx(async (q) => {
    if (await q.get("SELECT 1 FROM users WHERE email = ? UNION SELECT 1 FROM clients WHERE email = ? AND email_verified_at IS NOT NULL", email, email)) return null;
    // Signed up before but never confirmed: the latest form wins
    const row = await q.get(
      `INSERT INTO clients (name, email, phone, password, lang, created_at) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT (email) DO UPDATE SET name = excluded.name, phone = excluded.phone, password = excluded.password, lang = excluded.lang RETURNING id`,
      name, email, phone, hash, lang, nowIso(),
    );
    return row.id;
  });
  return id ? { secret: await newLink("email", "client", id) } : { known: true };
}

// The password is asked again: whoever signs up with somebody else's address never gets an account that person confirmed
export async function confirmEmail(secret, password) {
  const link = await readLink("email", secret);
  if (!link?.client_id) return { error: "expired" };
  if (!(await checkPassword(password, link.client_password))) return { error: "password" };
  await tx(async (q) => {
    await q.run("UPDATE clients SET email_verified_at = COALESCE(email_verified_at, ?) WHERE id = ?", nowIso(), link.client_id);
    await q.run("DELETE FROM account_tokens WHERE kind = 'email' AND client_id = ?", link.client_id);
  });
  return { who: "client", id: link.client_id };
}

// The link to choose a new password, or null when no account can use it
export async function forgotPassword(email) {
  const user = await get("SELECT id FROM users WHERE email = ? AND active = 1", email);
  const account = user ?? (await get("SELECT id FROM clients WHERE email = ? AND active = 1", email));
  return account ? newLink("password", user ? "user" : "client", account.id) : null;
}

// Opening the link proves the address, so it confirms it too. Every device is logged out.
export async function choosePassword(secret, password) {
  if (password.length < MIN_PASSWORD) return { error: "short" };
  const hash = await hashPassword(password);
  return tx(async (q) => {
    const link = await q.get(linkSql, fingerprint(secret), "password", nowIso());
    if (!link) return { error: "expired" };
    const who = link.user_id ? "user" : "client";
    const id = link.user_id ?? link.client_id;
    await q.run(`UPDATE ${table[who]} SET password = ? WHERE id = ?`, hash, id);
    await q.run(`DELETE FROM ${who === "user" ? "sessions" : "client_sessions"} WHERE ${column[who]} = ?`, id);
    await q.run(`DELETE FROM account_tokens WHERE ${column[who]} = ?`, id);
    if (who === "client") await q.run("UPDATE clients SET email_verified_at = COALESCE(email_verified_at, ?) WHERE id = ?", nowIso(), id);
    else await q.run("INSERT INTO history (at, user_name, action) SELECT ?, name, 'Nouveau mot de passe choisi par e-mail' FROM users WHERE id = ?", nowIso(), id);
    return { who, id };
  });
}

export const clientByEmail = (email) => get("SELECT id FROM clients WHERE email = ?", email);
