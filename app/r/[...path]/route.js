import { cookies } from "next/headers";
import { get } from "@/lib/server/db";
import { REFERRAL_COOKIE, REFERRAL_DAYS } from "@/lib/server/referral";

// Link shared by a commercial or a courtier: /r/CODE, or /r/CODE/apartment. Their code is remembered, then the visitor lands on the normal page.
export async function GET(_, { params }) {
  const [code, slug] = (await params).path;
  const person = await get("SELECT code FROM users WHERE code = ? AND active = 1 AND role IN ('commercial', 'courtier')", code.toUpperCase());
  if (person) (await cookies()).set(REFERRAL_COOKIE, person.code, { httpOnly: true, sameSite: "lax", path: "/", maxAge: REFERRAL_DAYS * 86400 });
  return new Response(null, { status: 307, headers: { Location: slug ? `/appartements/${encodeURIComponent(slug)}` : "/", "Cache-Control": "no-store" } });
}
