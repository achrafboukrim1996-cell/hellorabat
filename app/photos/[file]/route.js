import sharp from "sharp";
import { dataDir } from "@/lib/server/db";
import { readPhoto } from "@/lib/server/files";

// Apartment photos. The same name with .jpg gives the wide picture used in link previews.
export async function GET(_, { params }) {
  const { file } = await params;
  const preview = file.endsWith(".jpg");
  const photo = await readPhoto(dataDir, file.replace(/\.jpg$/, ".webp"));
  if (!photo) return new Response("Not found", { status: 404 });
  const body = preview ? await sharp(photo).resize(1200, 630, { fit: "cover" }).jpeg({ quality: 80 }).toBuffer() : photo;
  return new Response(body, {
    headers: { "Content-Type": preview ? "image/jpeg" : "image/webp", "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" },
  });
}
