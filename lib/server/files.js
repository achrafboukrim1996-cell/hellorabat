import { randomBytes } from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

// Apartment photos on disk. To store them elsewhere, only these functions change.
const NAME = /^[a-f0-9]{24}\.webp$/;

// The two libraries are loaded with the first photo sent: every page reads this file, and the site must start fast.
// iPhones save their photos as HEIC, which sharp cannot read.
async function open(sharp, input) {
  if (!/^ftyp(hei[cxms]|hev[cxms]|mif1|msf1)$/.test(input.toString("latin1", 4, 12))) return sharp(input, { limitInputPixels: 100_000_000 }).rotate();
  const { default: heicDecode } = await import("heic-decode");
  const { width, height, data } = await heicDecode({ buffer: input });
  return sharp(Buffer.from(data.buffer, data.byteOffset, data.byteLength), { raw: { width, height, channels: 4 } }).removeAlpha();
}

export async function storePhoto(dataDir, input) {
  const { default: sharp } = await import("sharp");
  const image = await open(sharp, input);
  const { data, info } = await image.resize({ width: 2400, height: 2400, fit: "inside", withoutEnlargement: true }).webp({ quality: 84 }).toBuffer({ resolveWithObject: true });
  const tiny = await sharp(data).resize(12).webp({ quality: 40 }).toBuffer();
  const file = `${randomBytes(12).toString("hex")}.webp`;
  await fs.writeFile(path.join(dataDir, "photos", file), data);
  return { file, width: info.width, height: info.height, blur: `data:image/webp;base64,${tiny.toString("base64")}` };
}

export const readPhoto = async (dataDir, file) => (NAME.test(file) ? fs.readFile(path.join(dataDir, "photos", file)).catch(() => null) : null);

export const listPhotos = async (dataDir) => (await fs.readdir(path.join(dataDir, "photos"))).filter((file) => NAME.test(file));

export async function removePhoto(dataDir, file) {
  if (NAME.test(file)) await fs.rm(path.join(dataDir, "photos", file), { force: true });
}
