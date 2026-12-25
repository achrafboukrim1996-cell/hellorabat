// Everything specific to this apartment. Empty or null values are simply not shown.
export const site = {
  name: "HelloRabat",

  // Public address, e.g. "https://www.example.com". Used for search engines and link previews.
  url: "",

  // Where booking requests and messages go: WhatsApp if there is a number, else e-mail,
  // else the Airbnb listing with the dates already filled in.
  whatsapp: "", // international format, digits only, e.g. "212600000000"
  email: "",
  airbnbId: "1373964921296893263",

  // Base price per night in dirhams. null shows "price depends on the dates".
  pricePerNight: null,

  maxGuests: 2,
  maxMonths: 12,

  // Passage Chérif, corner of avenue Allal Ben Abdellah and rue Ghaza
  lat: 34.021,
  lng: -6.8364,
};

export const siteUrl =
  site.url ||
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");

export const mapUrl = `https://www.google.com/maps/search/?api=1&query=${site.lat}%2C${site.lng}`;
