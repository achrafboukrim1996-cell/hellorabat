import { headers } from "next/headers";
import { site } from "../site";

export const REFERRAL_COOKIE = "hellorabat-apporteur";
export const REFERRAL_DAYS = 30;

// The address people really use, unless the public one is set
export async function publicAddress() {
  const h = await headers();
  return site.url || process.env.NEXT_PUBLIC_SITE_URL || `${h.get("x-forwarded-proto") ?? "http"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
}
