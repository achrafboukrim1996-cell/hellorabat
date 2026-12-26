// Fills the catalogue with invented apartments, to see the site with several of them.
// npm run demo            adds them
// npm run demo:retirer    removes them with their photos and any test booking made on them
// Never on the public site: the apartments do not exist. Photos: Unsplash, free licence.
import { randomBytes } from "node:crypto";
import { all, dataDir, get, nowIso, run, tx } from "../lib/server/db.js";
import { removePhoto, storePhoto } from "../lib/server/files.js";

const rooms = {
  living: { fr: "Le salon", en: "The living room", es: "El salón", ar: "الصالون" },
  bedroom: { fr: "La chambre", en: "The bedroom", es: "El dormitorio", ar: "غرفة النوم" },
  bedroom2: { fr: "La deuxième chambre", en: "The second bedroom", es: "El segundo dormitorio", ar: "غرفة النوم الثانية" },
  dining: { fr: "Le coin repas", en: "The dining area", es: "El comedor", ar: "ركن الطعام" },
  kitchen: { fr: "La cuisine", en: "The kitchen", es: "La cocina", ar: "المطبخ" },
  bathroom: { fr: "La salle de bain", en: "The bathroom", es: "El baño", ar: "الحمام" },
  stairs: { fr: "L’escalier", en: "The staircase", es: "La escalera", ar: "الدرج" },
};
const notice = {
  fr: "Appartement de démonstration, avec des photos d’illustration.",
  en: "Demonstration apartment, with stock photos.",
  es: "Apartamento de demostración, con fotos de ilustración.",
  ar: "شقة للعرض التجريبي، والصور توضيحية.",
};
const basics = ["wifi", "ac", "tv", "kitchen", "linen", "hairdryer"];

const demos = [
  {
    slug: "demo-atlas", name: "L’Atlas", city: "Rabat", district: "Agdal", lat: 33.9965, lng: -6.849,
    capacity: 4, bedrooms: 2, double: 2, single: 0, sofa: 0, bathrooms: 1, floor: 3, price: 750, weekend: 850, month: 14500, cleaning: 150, min: 2,
    amenities: [...basics, "coffee", "washer", "elevator", "desk"],
    photos: [["1554995207-c18c203602cb", "living"], ["1616137422495-1e9e46e2aa77", "bedroom"], ["1484154218962-a197022b5858", "kitchen"], ["1584622650111-993a426fbf0a", "bathroom"]],
    text: {
      fr: "Un salon clair, deux chambres et une cuisine équipée, au troisième étage avec ascenseur.",
      en: "A bright living room, two bedrooms and a fitted kitchen, on the third floor with a lift.",
      es: "Un salón luminoso, dos dormitorios y una cocina equipada, en la tercera planta con ascensor.",
      ar: "صالون مضيء وغرفتا نوم ومطبخ مجهز، في الطابق الثالث مع مصعد.",
    },
  },
  {
    slug: "demo-horizon", name: "L’Horizon", city: "Rabat", district: "Océan", lat: 34.0225, lng: -6.848,
    capacity: 2, bedrooms: 1, double: 1, single: 0, sofa: 0, bathrooms: 1, floor: 2, price: 550, weekend: 620, month: 10500, cleaning: 100, min: 1,
    amenities: [...basics, "coffee", "luggage"],
    photos: [["1631679706909-1844bbd07221", "living"], ["1588046130717-0eb0c9a3ba15", "bedroom"], ["1556912173-46c336c7fd55", "kitchen"], ["1552321554-5fefe8c9ef14", "bathroom"]],
    text: {
      fr: "Un deux-pièces pour deux, dans des tons clairs, avec un salon et une chambre séparée.",
      en: "A one-bedroom apartment for two in light tones, with a living room and a separate bedroom.",
      es: "Un apartamento para dos en tonos claros, con salón y dormitorio independiente.",
      ar: "شقة لشخصين بألوان فاتحة، فيها صالون وغرفة نوم منفصلة.",
    },
  },
  {
    slug: "demo-canopee", name: "La Canopée", city: "Rabat", district: "Souissi", lat: 33.975, lng: -6.835,
    capacity: 6, bedrooms: 3, double: 2, single: 2, sofa: 0, bathrooms: 2, floor: 0, price: 1600, weekend: 1850, month: 32000, cleaning: 300, min: 3,
    amenities: [...basics, "heating", "coffee", "washer", "dryer", "dishwasher", "parking", "cot"],
    photos: [["1600607687939-ce8a6c25118c", "living"], ["1600607687644-c7171b42498f", "bedroom"], ["1600585152220-90363fe7e115", "kitchen"], ["1620626011761-996317b8d101", "bathroom"], ["1618221195710-dd6b41faaea6", "living"]],
    text: {
      fr: "Un grand rez-de-chaussée pour une famille : trois chambres, deux salles de bain et une cuisine ouverte.",
      en: "A large ground-floor apartment for a family: three bedrooms, two bathrooms and an open kitchen.",
      es: "Una amplia planta baja para una familia: tres dormitorios, dos baños y cocina abierta.",
      ar: "شقة واسعة في الطابق الأرضي للعائلة: ثلاث غرف نوم وحمامان ومطبخ مفتوح.",
    },
  },
  {
    slug: "demo-arcade", name: "L’Arcade", city: "Rabat", district: "Médina", lat: 34.027, lng: -6.836,
    capacity: 4, bedrooms: 2, double: 1, single: 2, sofa: 0, bathrooms: 1, floor: 1, price: 680, weekend: 780, month: null, cleaning: 150, min: 2,
    amenities: [...basics, "heating", "luggage"],
    photos: [["1600210491892-03d54c0aaf87", "living"], ["1571508601891-ca5e7a713859", "bedroom"], ["1617325247661-675ab4b64ae2", "bedroom2"]],
    text: {
      fr: "Un salon aux fenêtres en arc et deux chambres, au premier étage.",
      en: "A living room with arched windows and two bedrooms, on the first floor.",
      es: "Un salón con ventanas en arco y dos dormitorios, en la primera planta.",
      ar: "صالون بنوافذ مقوسة وغرفتا نوم، في الطابق الأول.",
    },
  },
  {
    slug: "demo-jardin", name: "Le Jardin", city: "Rabat", district: "Les Orangers", lat: 34.015, lng: -6.849,
    capacity: 2, bedrooms: 1, double: 1, single: 0, sofa: 0, bathrooms: 1, floor: 4, price: 480, weekend: null, month: 9000, cleaning: 100, min: 1,
    amenities: [...basics, "desk", "iron"],
    photos: [["1502672260266-1c1ef2d93688", "living"], ["1615874959474-d609969a20ed", "bedroom"], ["1618220179428-22790b461013", "living"]],
    text: {
      fr: "Un petit appartement rempli de plantes, avec un vrai bureau pour travailler.",
      en: "A small apartment full of plants, with a proper desk to work at.",
      es: "Un pequeño apartamento lleno de plantas, con un escritorio para trabajar.",
      ar: "شقة صغيرة مليئة بالنباتات، فيها مكتب للعمل.",
    },
  },
  {
    slug: "demo-quai", name: "Le Quai", city: "Salé", district: "Marina", lat: 34.0285, lng: -6.8215,
    capacity: 5, bedrooms: 2, double: 2, single: 0, sofa: 1, bathrooms: 2, floor: 5, price: 980, weekend: 1150, month: 19500, cleaning: 200, min: 2,
    amenities: [...basics, "coffee", "washer", "dishwasher", "elevator", "parking", "security"],
    photos: [["1560448204-e02f11c3d0e2", "living"], ["1505693416388-ac5ce068fe85", "bedroom"], ["1560185007-cde436f6a4d0", "dining"], ["1560185127-6ed189bf02f4", "living"]],
    text: {
      fr: "Un cinquième étage avec de grandes fenêtres, deux chambres et un coin repas.",
      en: "A fifth-floor apartment with large windows, two bedrooms and a dining area.",
      es: "Una quinta planta con grandes ventanas, dos dormitorios y comedor.",
      ar: "شقة في الطابق الخامس بنوافذ كبيرة وغرفتي نوم وركن للطعام.",
    },
  },
  {
    slug: "demo-duplex", name: "Le Duplex", city: "Rabat", district: "Hay Riad", lat: 33.956, lng: -6.869,
    capacity: 6, bedrooms: 3, double: 3, single: 0, sofa: 0, bathrooms: 2, floor: 6, price: 1350, weekend: 1550, month: 27000, cleaning: 250, min: 2,
    amenities: [...basics, "heating", "coffee", "washer", "dryer", "dishwasher", "elevator", "parking", "desk"],
    photos: [["1565182999561-18d7dc61c393", "living"], ["1616594039964-ae9021a400a0", "bedroom"], ["1502005229762-cf1b2da7c5d6", "stairs"], ["1560185893-a55cbc8c57e8", "bedroom2"]],
    text: {
      fr: "Deux niveaux reliés par un escalier, un salon à double hauteur et trois chambres.",
      en: "Two levels joined by a staircase, a double-height living room and three bedrooms.",
      es: "Dos niveles unidos por una escalera, un salón de doble altura y tres dormitorios.",
      ar: "طابقان يربط بينهما درج، وصالون بسقف عالٍ وثلاث غرف نوم.",
    },
  },
  {
    slug: "demo-indigo", name: "L’Indigo", city: "Rabat", district: "Hassan", lat: 34.0205, lng: -6.829,
    capacity: 3, bedrooms: 1, double: 1, single: 0, sofa: 1, bathrooms: 1, floor: 2, price: 620, weekend: 700, month: 12000, cleaning: 120, min: 1,
    amenities: [...basics, "coffee", "washer", "iron"],
    photos: [["1493809842364-78817add7ffb", "living"], ["1540518614846-7eded433c457", "bedroom"], ["1586023492125-27b2c045efd7", "living"]],
    text: {
      fr: "Un salon avec parquet, une chambre séparée et un canapé-lit pour une troisième personne.",
      en: "A living room with wooden floors, a separate bedroom and a sofa bed for a third guest.",
      es: "Un salón con parqué, un dormitorio independiente y un sofá cama para una tercera persona.",
      ar: "صالون بأرضية خشبية وغرفة نوم منفصلة وأريكة سرير لشخص ثالث.",
    },
  },
];

async function add(d) {
  if (await get("SELECT id FROM apartments WHERE slug = ?", d.slug)) return console.log(`Déjà là : ${d.name}`);
  const images = await Promise.all(d.photos.map(async ([id]) => {
    const res = await fetch(`https://images.unsplash.com/photo-${id}?w=1800&q=80&fm=jpg&fit=max`, { signal: AbortSignal.timeout(30000) });
    if (!res.ok) throw new Error(`photo introuvable (${res.status})`);
    return Buffer.from(await res.arrayBuffer());
  }));
  const stored = [];
  try {
    for (const image of images) stored.push(await storePhoto(dataDir, image));
    const description = Object.fromEntries(Object.keys(notice).map((lang) => [lang, `${notice[lang]} ${d.text[lang]}`]));
    await tx(async (q) => {
      const { last } = await q.get("SELECT MAX(position) AS last FROM apartments");
      const { lastInsertRowid } = await q.run(
        `INSERT INTO apartments (slug, status, name, city, district, lat, lng, capacity, bedrooms, beds_double, beds_single, beds_sofa, bathrooms, floor,
           price, price_weekend, price_month, cleaning, min_nights, check_in, check_out, description, amenities, rules, ical_token, position, created_at)
         VALUES (?, 'online', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, '15:00', '11:00', ?, ?, ?, ?, ?, ?)`,
        d.slug, d.name, d.city, d.district, d.lat, d.lng, d.capacity, d.bedrooms, d.double, d.single, d.sofa, d.bathrooms, d.floor,
        d.price, d.weekend, d.month, d.cleaning, d.min, JSON.stringify(description), JSON.stringify(d.amenities), JSON.stringify(["noSmoking", "noParty", "quiet"]),
        randomBytes(16).toString("hex"), (last ?? 0) + 1, nowIso(),
      );
      for (const [position, p] of stored.entries()) {
        await q.run(
          "INSERT INTO photos (apartment_id, file, width, height, blur, caption, position) VALUES (?, ?, ?, ?, ?, ?, ?)",
          lastInsertRowid, p.file, p.width, p.height, p.blur, JSON.stringify(rooms[d.photos[position][1]]), position,
        );
      }
    });
  } catch (error) {
    for (const p of stored) await removePhoto(dataDir, p.file);
    throw error;
  }
  console.log(`Ajouté : ${d.name}, ${d.district}`);
}

async function remove(d) {
  const a = await get("SELECT id, name FROM apartments WHERE slug = ?", d.slug);
  if (!a) return;
  // Renamed in the admin: it may have become a real apartment
  if (a.name !== d.name) return console.log(`Gardé : ${a.name}, car son nom a été changé`);
  const photos = await all("SELECT file FROM photos WHERE apartment_id = ?", a.id);
  await run("DELETE FROM affiliation_log WHERE apartment_id = ?1 OR booking_id IN (SELECT id FROM bookings WHERE apartment_id = ?1)", a.id);
  const { changes } = await run("DELETE FROM bookings WHERE apartment_id = ?", a.id);
  // Their commissions went with them, so what was paid for them must not stay in the sums
  await run("UPDATE commission_payments SET amount = (SELECT COALESCE(SUM(amount), 0) FROM commissions WHERE payment_id = commission_payments.id)");
  await run("DELETE FROM commission_payments WHERE id NOT IN (SELECT payment_id FROM commissions WHERE payment_id IS NOT NULL)");
  await run("DELETE FROM apartments WHERE id = ?", a.id);
  for (const p of photos) await removePhoto(dataDir, p.file);
  console.log(`Retiré : ${d.name}${changes ? `, avec ${changes} réservation(s) de test` : ""}`);
}

const work = process.argv[2] === "retirer" ? remove : add;
try {
  for (const d of demos) await work(d);
} catch (error) {
  console.error(`Arrêté : ${error.message}. Relancez la commande, elle reprendra où elle s’est arrêtée.`);
  process.exitCode = 1;
}
