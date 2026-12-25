import { blockedRanges, publicApartment, syncIcal } from "@/lib/server/apartments";

// Nights already taken in one apartment. Only dates leave the server, never who booked.
export async function GET(request) {
  const apartment = await publicApartment(new URL(request.url).searchParams.get("appartement"));
  if (!apartment) return Response.json([], { status: 404 });
  await syncIcal(apartment);
  return Response.json(await blockedRanges(apartment.id), { headers: { "Cache-Control": "no-store" } });
}
