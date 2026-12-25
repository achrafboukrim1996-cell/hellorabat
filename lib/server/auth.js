import { randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { get, nowIso, run } from "./db";
import { checkPassword, fingerprint } from "./password";

const COOKIE = "hellorabat-session";
const DAYS = 14;

export const roles = { admin: "Administrateur", commercial: "Commercial", accueil: "Accueil / ménage", courtier: "Courtier" };

// Who can open what. Every page and every action goes through requireUser with one of these names.
const access = {
  apartments: ["admin"],
  bookings: ["admin", "commercial"],
  planning: ["admin", "commercial", "accueil"],
  tasks: ["admin", "accueil"],
  commissions: ["admin", "commercial", "courtier"],
  payouts: ["admin"],
  team: ["admin"],
  messages: ["admin", "commercial"],
  settings: ["admin"],
  history: ["admin"],
};
export const can = (user, section) => access[section].includes(user.role);

// The team and the guests share one cookie, but their sessions are in two tables: a guest is never read as somebody of the team
export const currentUser = cache(async () => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const user = await get(
    "SELECT u.id, u.name, u.email, u.role, u.code, u.rate_type, u.rate_value FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires_at > ? AND u.active = 1",
    fingerprint(token), nowIso(),
  );
  return user ?? null;
});

export const currentClient = cache(async () => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const client = await get(
    "SELECT c.id, c.name, c.email FROM client_sessions s JOIN clients c ON c.id = s.client_id WHERE s.token = ? AND s.expires_at > ? AND c.active = 1 AND c.email_verified_at IS NOT NULL",
    fingerprint(token), nowIso(),
  );
  return client ?? null;
});

export async function requireUser(section) {
  const user = await currentUser();
  if (!user) redirect("/connexion");
  if (section && !can(user, section)) redirect("/gestion");
  return user;
}

// Slows down password guessing: ten wrong tries per address and account every quarter of an hour, fifty per account from anywhere
const tries = (globalThis.hellorabatTries ??= new Map());
export function tooMany(key, limit, minutes = 15) {
  const now = Date.now();
  if (tries.size > 5000) for (const [k, t] of tries) if (t.until < now) tries.delete(k);
  const entry = tries.get(key);
  if (!entry || entry.until < now) {
    tries.set(key, { count: 1, until: now + minutes * 60000 });
    return false;
  }
  entry.count += 1;
  return entry.count > limit;
}

export async function clientIp() {
  const h = await headers();
  return h.get("x-real-ip") || h.get("x-forwarded-for")?.split(",").pop().trim() || "local";
}

// One door for everybody. Gives { who, id } once the session is open, or { error }: "wrong", "locked" or "unverified".
export async function logIn(email, password) {
  const key = email.trim().toLowerCase();
  const attempt = `login ${await clientIp()} ${key}`;
  if (tooMany(attempt, 10) || tooMany(`login ${key}`, 50)) return { error: "locked" };
  const [user, client] = await Promise.all([get("SELECT id, password, active FROM users WHERE email = ?", key), get("SELECT id, password, active, email_verified_at FROM clients WHERE email = ?", key)]);
  // Both are always checked, so the time it takes says nothing about who has an account
  const [isUser, isClient] = await Promise.all([checkPassword(password, user?.password), checkPassword(password, client?.password)]);
  const found = isUser && user.active ? { who: "user", id: user.id } : isClient && client.active ? { who: "client", id: client.id } : null;
  if (!found) return { error: "wrong" };
  if (found.who === "client" && !client.email_verified_at) return { error: "unverified" };
  tries.delete(attempt);
  await openSession(found);
  return found;
}

const sessions = { user: ["sessions", "user_id"], client: ["client_sessions", "client_id"] };

export async function openSession({ who, id }) {
  await closeSession();
  const [table, owner] = sessions[who];
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + DAYS * 86400000);
  await run(`DELETE FROM ${table} WHERE expires_at < ?`, nowIso());
  await run(`INSERT INTO ${table} (token, ${owner}, expires_at) VALUES (?, ?, ?)`, fingerprint(token), id, expires.toISOString());
  const https = (await headers()).get("x-forwarded-proto") === "https";
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: https, path: "/", expires });
}

async function closeSession() {
  const token = (await cookies()).get(COOKIE)?.value;
  if (token) for (const [table] of Object.values(sessions)) await run(`DELETE FROM ${table} WHERE token = ?`, fingerprint(token));
}

export async function logOut() {
  await closeSession();
  (await cookies()).delete(COOKIE);
}

export const log = (user, action, q = { run }) => q.run("INSERT INTO history (at, user_name, action) VALUES (?, ?, ?)", nowIso(), user?.name ?? "Site", action);
