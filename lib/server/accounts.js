import { randomBytes } from "node:crypto";
import { get, nowIso, tx } from "./db";
import { checkPassword, fingerprint, hashPassword } from "./password";

// Guest accounts, and the links sent by e-mail to everybody.
// "who" says what an account is: "user" for the team, "affiliate", or "client" for the guests. The first two live in "users".
// An address may exist on both sides (somebody who booked, then joined the team): the team comes first.
export const MIN_PASSWORD = 10;
export const HOURS = { email: 48, password: 1 };
const table = { user: "users", affiliate: "users", client: "clients" };
const column = { user: "user_id", affiliate: "user_id", client: "client_id" };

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

// Affiliates may confirm their address and change their password whatever their status: it opens nothing by itself
const linkSql = `SELECT t.user_id, t.client_id, u.role, COALESCE(u.password, c.password) AS password FROM account_tokens t LEFT JOIN users u ON u.id = t.user_id LEFT JOIN clients c ON c.id = t.client_id
  WHERE t.token = ? AND t.kind = ? AND t.expires_at > ? AND (u.active = 1 OR u.role = 'courtier' OR c.active = 1)`;
const ownerOf = (link) => (link.client_id ? { who: "client", id: link.client_id } : { who: link.role === "courtier" ? "affiliate" : "user", id: link.user_id });

export const readLink = async (kind, secret) => (typeof secret === "string" && secret ? get(linkSql, fingerprint(secret), kind, nowIso()) : undefined);

// Returns { secret } to send to a new guest, or { known } when the address already has an account.
// The page answers the same thing in both cases, so nobody can find out who has an account.
export async function signUp({ name, email, phone, password, lang }) {
  const hash = await hashPassword(password);
  const id = await tx(async (q) => {
    // Somebody who asked to become an affiliate with this address, without confirming it, must not stand in the way
    if (await q.get("SELECT 1 FROM users u LEFT JOIN affiliates a ON a.user_id = u.id WHERE u.email = ? AND NOT (u.role = 'courtier' AND a.email_verified_at IS NULL) UNION SELECT 1 FROM clients WHERE email = ? AND email_verified_at IS NOT NULL", email, email)) return null;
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

// The password is asked again: whoever signs up with somebody else's address never gets an account that person confirmed.
// `waiting`: an affiliate whom the owner has not answered yet.
export async function confirmEmail(secret, password) {
  const link = await readLink("email", secret);
  if (!link || ownerOf(link).who === "user") return { error: "expired" };
  if (!(await checkPassword(password, link.password))) return { error: "password" };
  const { who, id } = ownerOf(link);
  await tx(async (q) => {
    await q.run(`UPDATE ${who === "client" ? "clients" : "affiliates"} SET email_verified_at = COALESCE(email_verified_at, ?) WHERE ${who === "client" ? "id" : "user_id"} = ?`, nowIso(), id);
    await q.run(`DELETE FROM account_tokens WHERE kind = 'email' AND ${column[who]} = ?`, id);
  });
  if (who === "affiliate" && (await get("SELECT 1 FROM affiliates WHERE user_id = ? AND status = 'pending'", id))) return { who, id, waiting: true };
  return { who, id };
}

// The link to choose a new password, or null when no account can use it
export async function forgotPassword(email) {
  const user = await get("SELECT u.id, u.role, a.email_verified_at FROM users u LEFT JOIN affiliates a ON a.user_id = u.id WHERE u.email = ? AND (u.active = 1 OR u.role = 'courtier')", email);
  const client = await get("SELECT id FROM clients WHERE email = ? AND active = 1", email);
  const affiliate = user?.role === "courtier";
  // Anybody can ask to become an affiliate with somebody else's address: until it is confirmed, the guest account comes first
  if (user && !(client && affiliate && !user.email_verified_at)) return newLink("password", affiliate ? "affiliate" : "user", user.id);
  return client ? newLink("password", "client", client.id) : null;
}

// Opening the link proves the address, so it confirms it too. Every device is logged out.
export async function choosePassword(secret, password) {
  if (password.length < MIN_PASSWORD) return { error: "short" };
  const hash = await hashPassword(password);
  return tx(async (q) => {
    const link = await q.get(linkSql, fingerprint(secret), "password", nowIso());
    if (!link) return { error: "expired" };
    const { who, id } = ownerOf(link);
    await q.run(`UPDATE ${table[who]} SET password = ? WHERE id = ?`, hash, id);
    await q.run(`DELETE FROM ${who === "client" ? "client_sessions" : "sessions"} WHERE ${column[who]} = ?`, id);
    await q.run(`DELETE FROM account_tokens WHERE ${column[who]} = ?`, id);
    if (who === "client") await q.run("UPDATE clients SET email_verified_at = COALESCE(email_verified_at, ?) WHERE id = ?", nowIso(), id);
    // Whoever asked with this address may have been somebody else: their bank details do not stay
    else if (who === "affiliate") await q.run("UPDATE affiliates SET email_verified_at = ?, bank = '' WHERE user_id = ? AND email_verified_at IS NULL", nowIso(), id);
    if (who !== "client") await q.run("INSERT INTO history (at, user_name, action) SELECT ?, name, 'Nouveau mot de passe choisi par e-mail' FROM users WHERE id = ?", nowIso(), id);
    return { who, id };
  });
}
