// Well-known places in Rabat, to tell how far an apartment is on foot
export const places = [
  { id: "medina", lat: 34.0245, lng: -6.8372 },
  { id: "gare", lat: 34.0163, lng: -6.8355 },
  { id: "oudayas", lat: 34.0319, lng: -6.8366 },
  { id: "tourHassan", lat: 34.0241, lng: -6.8229 },
  { id: "mausolee", lat: 34.0236, lng: -6.8216 },
];

const METRES_PER_DEGREE = 111320;
const DETOUR = 1.4; // streets are never straight
const METRES_PER_MINUTE = 78;

// Estimated walking times, nearest first. Beyond 45 minutes nobody walks, so the place is left out.
export function walksFrom({ lat, lng }) {
  if (lat === null || lng === null) return [];
  return places
    .map((p) => {
      const north = (p.lat - lat) * METRES_PER_DEGREE;
      const east = (p.lng - lng) * METRES_PER_DEGREE * Math.cos((lat * Math.PI) / 180);
      return { id: p.id, minutes: Math.max(1, Math.round((Math.hypot(north, east) * DETOUR) / METRES_PER_MINUTE)) };
    })
    .filter((p) => p.minutes <= 45)
    .sort((a, b) => a.minutes - b.minutes);
}

export const mapUrl = ({ lat, lng }) => `https://www.google.com/maps/search/?api=1&query=${lat}%2C${lng}`;
