import { randomBytes } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { storePhoto } from "./files.js";

// First start only: puts "Le Secret" in the catalogue, from the photos and facts already on the site.
// Its price is left empty on purpose, the agency has not given it yet.
const photo = (file, fr, en, es, ar) => ({ file, caption: { fr, en, es, ar } });
const photos = [
  photo("appartement/sejour-jour", "La grande pièce, de jour", "The main room by day", "La estancia principal, de día", "الغرفة الكبيرة نهاراً"),
  photo("appartement/sejour-soir", "La grande pièce, le soir", "The main room in the evening", "La estancia principal, de noche", "الغرفة الكبيرة مساءً"),
  photo("appartement/salon", "Le salon", "The living area", "El salón", "الصالون"),
  photo("appartement/lit", "Le lit et les serviettes", "The bed and towels", "La cama y las toallas", "السرير والمناشف"),
  photo("appartement/sejour-bureau", "La pièce, vue du bureau", "The room seen from the desk", "La estancia vista desde el escritorio", "الغرفة من جهة المكتب"),
  photo("appartement/bureau", "Le bureau", "The desk", "El escritorio", "المكتب"),
  photo("appartement/television", "La télévision et la climatisation", "The TV and air conditioning", "La televisión y el aire acondicionado", "التلفاز والمكيف"),
  photo("appartement/cuisine", "La cuisine", "The kitchen", "La cocina", "المطبخ"),
  photo("appartement/coin-cafe", "Le coin café", "The coffee corner", "El rincón del café", "ركن القهوة"),
  photo("appartement/vaisselle", "La vaisselle", "The dishes", "La vajilla", "الأواني"),
  photo("appartement/lave-linge", "Le lave-linge séchant", "The washer-dryer", "La lavadora secadora", "الغسالة مع المجفف"),
  photo("appartement/salle-de-bain", "La salle de bain", "The bathroom", "El baño", "الحمام"),
  photo("appartement/lavabo", "Le lavabo et le sèche-cheveux", "The washbasin and hairdryer", "El lavabo y el secador", "المغسلة ومجفف الشعر"),
  photo("appartement/toilettes", "Les toilettes", "The toilet", "El aseo", "المرحاض"),
  photo("appartement/couloir", "Le couloir", "The hallway", "El pasillo", "الممر"),
  photo("appartement/rangement", "Le placard de ménage", "The cleaning cupboard", "El armario de limpieza", "خزانة التنظيف"),
  photo("appartement/serrure", "La serrure à code", "The keypad lock", "La cerradura con código", "القفل بالرمز"),
  photo("quartier/passage-cherif", "Le passage Chérif, devant l’entrée de l’immeuble", "Passage Chérif, by the building entrance", "El pasaje Chérif, junto a la entrada del edificio", "ممر الشريف أمام مدخل العمارة"),
  photo("quartier/immeuble", "L’immeuble, avenue Allal Ben Abdellah", "The building on avenue Allal Ben Abdellah", "El edificio, en la avenida Allal Ben Abdellah", "العمارة في شارع علال بن عبد الله"),
];

const description = {
  fr: "Un appartement entier pour deux, au cinquième étage d’un immeuble du centre de Rabat. Le lit, le salon et le bureau partagent une grande pièce. La cuisine et la salle de bain sont à part.",
  en: "A whole apartment for two, on the fifth floor of a building in central Rabat. The bed, living area and desk share one large room. The kitchen and bathroom are separate.",
  es: "Un apartamento entero para dos, en la quinta planta de un edificio del centro de Rabat. La cama, el salón y el escritorio comparten una gran estancia. La cocina y el baño están aparte.",
  ar: "شقة كاملة لشخصين في الطابق الخامس من عمارة في وسط الرباط. السرير والصالون والمكتب في غرفة كبيرة واحدة، والمطبخ والحمام منفصلان.",
};
const amenities = ["wifi", "ac", "heating", "tv", "kitchen", "coffee", "washer", "dryer", "iron", "hairdryer", "linen", "desk", "elevator", "selfCheckin", "luggage", "smokeAlarm"];
const rules = ["noSmoking", "noPets", "noParty", "quiet", "marriage"];

export async function seed(q, dataDir) {
  const now = new Date().toISOString();
  await q.run(
    `INSERT INTO apartments (id, slug, status, name, city, district, address, lat, lng, capacity, bedrooms, beds_double, beds_sofa, bathrooms, floor, description, amenities, rules, airbnb_id, ical_token, created_at)
     VALUES (1, 'le-secret', 'online', 'Le Secret', 'Rabat', 'Hassan', 'Passage Chérif, avenue Allal Ben Abdellah', 34.021, -6.8364, 2, 0, 1, 1, 1, 5, ?, ?, ?, '1373964921296893263', ?, ?)`,
    JSON.stringify(description), JSON.stringify(amenities), JSON.stringify(rules), randomBytes(16).toString("hex"), now,
  );
  for (const [position, it] of photos.entries()) {
    const stored = await storePhoto(dataDir, await fs.readFile(path.join(process.cwd(), "public", "images", `${it.file}.webp`)));
    await q.run(
      "INSERT INTO photos (apartment_id, file, width, height, blur, caption, position) VALUES (1, ?, ?, ?, ?, ?, ?)",
      stored.file, stored.width, stored.height, stored.blur, JSON.stringify(it.caption), position,
    );
  }
  await q.run("INSERT INTO settings (key, value) VALUES ('seeded', ?)", now);
}
