import { createHash, randomBytes } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { get, nowIso, run } from "./db";
import { checkPassword } from "./password";

const COOKIE = "hellorabat-session";
const DAYS = 14;
const digest = (token) => createHash("sha256").update(token).digest("hex");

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

export const currentUser = cache(async () => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const user = await get(
    "SELECT u.id, u.name, u.email, u.role, u.code, u.rate_type, u.rate_value FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token = ? AND s.expires_at > ? AND u.active = 1",
    digest(token), nowIso(),
  );
  return user ?? null;
});

export async function requireUser(section) {
  const user = await currentUser();
  if (!user) redirect("/gestion/connexion");
  if (section && !can(user, section)) redirect("/gestion");
  return user;
}

// Slows down password guessing: ten wrong tries per address and per account every quarter of an hour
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

export async function logIn(email, password) {
  const key = email.trim().toLowerCase();
  if (tooMany(`login ${await clientIp()} ${key}`, 10)) return "Trop d’essais. Réessayez dans 15 minutes.";
  const user = await get("SELECT id, password, active FROM users WHERE email = ?", key);
  if (!(await checkPassword(password, user?.password)) || !user.active) return "E-mail ou mot de passe incorrect.";

  const token = randomBytes(32).toString("base64url");
  const expires = new Date(Date.now() + DAYS * 86400000);
  await run("DELETE FROM sessions WHERE expires_at < ?", nowIso());
  await run("INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)", digest(token), user.id, expires.toISOString());
  const https = (await headers()).get("x-forwarded-proto") === "https";
  (await cookies()).set(COOKIE, token, { httpOnly: true, sameSite: "lax", secure: https, path: "/", expires });
  return null;
}

export async function logOut() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await run("DELETE FROM sessions WHERE token = ?", digest(token));
  jar.delete(COOKIE);
}

export const log = (user, action, q = { run }) => q.run("INSERT INTO history (at, user_name, action) VALUES (?, ?, ?)", nowIso(), user?.name ?? "Site", action);
