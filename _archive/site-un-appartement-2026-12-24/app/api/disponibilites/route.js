import { today } from "@/lib/dates";
import { parseIcal } from "@/lib/ical";

// Nights already taken, read from the Airbnb calendar export (AIRBNB_ICAL_URL in .env.local).
// The feed address is private: only the dates ever leave the server.
export async function GET() {
  const url = process.env.AIRBNB_ICAL_URL;
  if (!url) return Response.json({ synced: false, blocked: [] });

  try {
    const res = await fetch(url, { next: { revalidate: 900 }, signal: AbortSignal.timeout(8000) });
    const text = res.ok ? await res.text() : "";
    if (!text.includes("BEGIN:VCALENDAR")) throw new Error(`unexpected answer (${res.status})`);
    const now = today();
    return Response.json(
      { synced: true, blocked: parseIcal(text).filter(([, end]) => end > now) },
      { headers: { "Cache-Control": "public, max-age=300, s-maxage=900" } },
    );
  } catch (error) {
    console.error("Airbnb calendar:", error.message);
    return Response.json({ synced: false, blocked: [] }, { headers: { "Cache-Control": "no-store" } });
  }
}
