import { randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { href } from "../routes";
import { get, nowIso, run } from "./db";
import { checkPassword, fingerprint } from "./password";

const COOKIE = "hellorabat-session";
const DAYS = 14;
export const teamDoor = "/connexion?espace=equipe";

export const roles = { admin: "Administrateur", commercial: "Commercial", accueil: "Accueil / ménage", courtier: "Affilié" };

// Who can open what. Every page and every action goes through requireUser with one of these names.
const access = {
  apartments: ["admin"],
  bookings: ["admin", "commercial"],
  planning: ["admin", "commercial", "accueil"],
  tasks: ["admin", "accueil"],
  commissions: ["admin", "commercial"],
  payouts: ["admin"],
  affiliates: ["admin"],
  team: ["admin"],
  messages: ["admin", "commercial"],
  settings: ["admin"],
  history: ["admin"],
};
export const can = (user, section) => access[section].includes(user.role);

// Everybody shares one cookie, but each of these three only recognises its own people:
// neither a guest nor an affiliate is ever read as somebody of the team.
export const currentUser = cache(async () => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const user = await get(
    "SELECT u.id, u.name, u.email, u.role, u.code FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires_at > ? AND u.active = 1 AND u.role <> 'courtier'",
    fingerprint(token), nowIso(),
  );
  return user ?? null;
});

// Also gives the affiliates who are refused or suspended: they may log in, only to read where they stand
export const currentAffiliate = cache(async () => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const affiliate = await get(
    `SELECT u.id, u.name, u.email, u.phone, u.code, a.status, a.city, a.bank
     FROM sessions s JOIN users u ON u.id = s.user_id JOIN affiliates a ON a.user_id = u.id WHERE s.token = ? AND s.expires_at > ? AND u.role = 'courtier'`,
    fingerprint(token), nowIso(),
  );
  return affiliate ?? null;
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
  if (!user) redirect(teamDoor);
  if (section && !can(user, section)) redirect("/gestion");
  return user;
}

// Every action and export of the affiliates' space goes through here. The page itself shows the others why it is closed.
export async function requireAffiliate(lang = "fr") {
  const affiliate = await currentAffiliate();
  if (affiliate?.status !== "active") redirect(href(lang, affiliate ? "/affilie" : "/connexion"));
  return affiliate;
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

// Only the last address was added by the server. The others, and x-real-ip, are whatever the visitor wants to send.
export async function clientIp() {
  return (await headers()).get("x-forwarded-for")?.split(",").pop().trim() || "local";
}

// One door for everybody. "who" is "user" for the team, "affiliate" or "client".
// Gives { who, id } once the session is open, or { error }: "wrong", "locked", "unverified",
// or "team" when the team's door is asked for (`team`) and the account is somebody else's.
export async function logIn(email, password, { team = false } = {}) {
  const key = email.trim().toLowerCase();
  const attempt = `login ${await clientIp()} ${key}`;
  if (tooMany(attempt, 10) || tooMany(`login ${key}`, 50)) return { error: "locked" };
  const [user, client] = await Promise.all([get("SELECT id, password, active, role FROM users WHERE email = ?", key), get("SELECT id, password, active, email_verified_at FROM clients WHERE email = ?", key)]);
  // Both are always checked, so the time it takes says nothing about who has an account
  const [isUser, isClient] = await Promise.all([checkPassword(password, user?.password), checkPassword(password, client?.password)]);
  const affiliate = user?.role === "courtier";
  const asClient = isClient && client.active ? { who: "client", id: client.id } : null;
  const asUser = isUser && (user.active || affiliate) ? { who: affiliate ? "affiliate" : "user", id: user.id } : null;
  // Only a guest has to confirm their address
  const found = asUser ?? asClient;
  if (!found) return { error: "wrong" };
  if (team && found.who !== "user") return { error: "team" };
  if (found.who === "client" && !client.email_verified_at) return { error: "unverified", ...found };
  tries.delete(attempt);
  await openSession(affiliate && asUser && asClient && client.email_verified_at ? { ...found, client: client.id } : found);
  return found;
}

const sessions = { user: ["sessions", "user_id"], affiliate: ["sessions", "user_id"], client: ["client_sessions", "client_id"] };

// `client`: an affiliate who is also a guest, with the same address, opens both of their spaces at once
export async function openSession({ who, id, client = null }) {
  await closeSession();
  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + DAYS * 86400000);
  for (const [kind, person] of [[who, id], ["client", client]]) {
    if (!person) continue;
    const [table, owner] = sessions[kind];
    await run(`DELETE FROM ${table} WHERE expires_at < ?`, nowIso());
    await run(`INSERT INTO ${table} (token, ${owner}, expires_at) VALUES (?, ?, ?)`, fingerprint(token), person, expires.toISOString());
  }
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

// For what saves by itself: the same change by the same person is written once an hour
export const logOnce = (user, action) => run("INSERT INTO history (at, user_name, action) SELECT ?1, ?2, ?3 WHERE NOT EXISTS (SELECT 1 FROM history WHERE user_name = ?2 AND action = ?3 AND at > ?4)", nowIso(), user.name, action, new Date(Date.now() - 3600000).toISOString());
export const log = (user, action, q = { run }) => q.run("INSERT INTO history (at, user_name, action) VALUES (?, ?, ?)", nowIso(), user?.name ?? "Site", action);
