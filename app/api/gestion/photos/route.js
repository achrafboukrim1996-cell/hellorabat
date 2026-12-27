import { revalidatePath } from "next/cache";
import { can, currentUser, log } from "@/lib/server/auth";
import { dataDir, get, run } from "@/lib/server/db";
import { removePhoto, storePhoto } from "@/lib/server/files";

const MAX_BYTES = 25 * 1024 * 1024;
const refuse = (error, status) => Response.json({ error }, { status });

// Receives one photo at a time, as the raw file
export async function POST(request) {
  const origin = request.headers.get("origin");
  if (!origin || new URL(origin).host !== (request.headers.get("x-forwarded-host") ?? request.headers.get("host"))) return refuse("Envoi refusé.", 403);
  const user = await currentUser();
  if (!user || !can(user, "apartments")) return refuse("Reconnectez-vous pour ajouter des photos.", 403);
  if (Number(request.headers.get("content-length")) > MAX_BYTES) return refuse("Photo trop lourde, 25 Mo au maximum.", 413);

  const apartment = await get("SELECT id, name FROM apartments WHERE id = ?", Number(new URL(request.url).searchParams.get("appartement")) || 0);
  if (!apartment) return refuse("Appartement introuvable.", 404);
  const input = Buffer.from(await request.arrayBuffer());
  if (input.length > MAX_BYTES) return refuse("Photo trop lourde, 25 Mo au maximum.", 413);

  let stored;
  try {
    stored = await storePhoto(dataDir, input);
  } catch {
    return refuse("Format non reconnu. Envoyez des photos JPG, PNG, WebP ou HEIC.", 415);
  }
  try {
    const { last } = await get("SELECT MAX(position) AS last FROM photos WHERE apartment_id = ?", apartment.id);
    await run("INSERT INTO photos (apartment_id, file, width, height, blur, position) VALUES (?, ?, ?, ?, ?, ?)", apartment.id, stored.file, stored.width, stored.height, stored.blur, (last ?? -1) + 1);
  } catch (error) {
    await removePhoto(dataDir, stored.file);
    throw error;
  }
  await log(user, `${apartment.name} : une photo ajoutée`);
  revalidatePath("/", "layout");
  return Response.json({ ok: true, src: `/photos/${stored.file}` });
}
