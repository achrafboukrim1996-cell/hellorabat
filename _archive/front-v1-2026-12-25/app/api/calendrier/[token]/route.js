import { addDays, today } from "@/lib/dates";
import { all, get } from "@/lib/server/db";

const compact = (date) => date.replaceAll("-", "");

// Calendar that Airbnb or Booking import, so nights booked here close there too. The secret token is the only way in.
export async function GET(_, { params }) {
  const token = (await params).token.replace(/\.ics$/, "");
  const apartment = await get("SELECT id FROM apartments WHERE ical_token = ?", token);
  if (!apartment) return new Response("Not found", { status: 404 });

  const since = addDays(today(), -30);
  const [bookings, blocks] = await Promise.all([
    all("SELECT ref AS id, check_in AS start, check_out AS stop FROM bookings WHERE apartment_id = ? AND status = 'confirmed' AND check_out > ?", apartment.id, since),
    all("SELECT 'bloc-' || id AS id, first_night AS start, free_day AS stop FROM blocks WHERE apartment_id = ? AND free_day > ?", apartment.id, since),
  ]);
  const stamp = `${new Date().toISOString().replace(/[-:]|\.\d+/g, "")}`;
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//HelloRabat//Calendrier//FR",
    "CALSCALE:GREGORIAN",
    ...[...bookings, ...blocks].flatMap((e) => [
      "BEGIN:VEVENT", `UID:${e.id}@hellorabat`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${compact(e.start)}`, `DTEND;VALUE=DATE:${compact(e.stop)}`, "SUMMARY:HelloRabat, occupé", "END:VEVENT",
    ]),
    "END:VCALENDAR",
  ];
  return new Response(`${lines.join("\r\n")}\r\n`, { headers: { "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "no-store" } });
}
