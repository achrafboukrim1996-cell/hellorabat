import { cookies, headers } from "next/headers";
import { today } from "../dates";
import { site } from "../site";
import { clientIp, currentAffiliate, currentUser, tooMany } from "./auth";
import { get, run } from "./db";
import { getSettings } from "./settings";

const COOKIE = "hellorabat-apporteur"; // the code of the last link this visitor opened
const COUNTED = "hellorabat-clic"; // the same code, once this browser has been counted today

// The address people really use, unless the public one is set
export async function publicAddress() {
  const h = await headers();
  return site.url || process.env.NEXT_PUBLIC_SITE_URL || `${h.get("x-forwarded-proto") ?? "http"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
}

// Works on any page of the site. next.config.mjs sends it through /r/CODE.
export const linkOf = (address, code, path = "/") => `${address}${path}?ref=${code}`;

// How long a link counts, chosen by the owner
export const referralDays = async () => Number((await getSettings()).referral_days) || 30;

// A code only works for somebody who may bring bookings today
const ownerOf = (code) => get("SELECT id, code FROM users WHERE code = ? AND active = 1 AND role IN ('commercial', 'courtier')", code.toUpperCase());

// Who sent the visitor of this request, if anybody
export async function referrerOfVisitor() {
  const code = (await cookies()).get(COOKIE)?.value;
  return (code && (await ownerOf(code))?.id) || null;
}

// Somebody opened a link. The last one wins, and an unknown code changes nothing.
// Each browser counts once a day. Robots, for example the ones that draw a preview in WhatsApp, and the owner of the link never do.
export async function openLink(code, robot = false) {
  const person = await ownerOf(code);
  if (!person) return;
  const jar = await cookies();
  const keep = (name, days) => jar.set(name, person.code, { httpOnly: true, sameSite: "lax", path: "/", maxAge: days * 86400 });
  const counted = jar.get(COUNTED)?.value === person.code;
  keep(COOKIE, await referralDays());
  if (robot || counted) return;
  const me = (await currentUser()) ?? (await currentAffiliate());
  if (me?.id === person.id || tooMany(`click ${person.id} ${await clientIp()}`, 30, 60)) return;
  keep(COUNTED, 1);
  await run("INSERT INTO affiliate_clicks (user_id, day, clicks) VALUES (?, ?, 1) ON CONFLICT (user_id, day) DO UPDATE SET clicks = clicks + 1", person.id, today());
}

export const clicksOf = async (id) => (await get("SELECT COALESCE(SUM(clicks), 0) AS n FROM affiliate_clicks WHERE user_id = ?", id)).n;
