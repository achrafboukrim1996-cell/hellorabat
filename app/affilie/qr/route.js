import { requireAffiliate } from "@/lib/server/auth";
import { qrPng } from "@/lib/server/qr";
import { linkOf, publicAddress } from "@/lib/server/referral";

// The code of the person who asks, to print or to send
export async function GET() {
  const { code } = await requireAffiliate();
  return new Response(await qrPng(linkOf(await publicAddress(), code)), {
    headers: { "Content-Type": "image/png", "Content-Disposition": `attachment; filename="hellorabat-${code}.png"`, "Cache-Control": "no-store" },
  });
}
