import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

const derive = promisify(scrypt);
const LETTERS = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";

// Secrets kept in a cookie or sent in a link are stored this way: reading the database gives nothing usable
export const fingerprint = (secret) => createHash("sha256").update(secret).digest("hex");

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await derive(password.normalize("NFKC"), salt, 32);
  return `${salt.toString("hex")}:${key.toString("hex")}`;
}

export async function checkPassword(password, stored) {
  const [salt, key] = (stored || `${"0".repeat(32)}:${"0".repeat(64)}`).split(":").map((part) => Buffer.from(part, "hex"));
  const same = timingSafeEqual(await derive(password.normalize("NFKC"), salt, 32), key);
  return Boolean(stored) && same;
}

// The code of somebody's link: their first name and three digits, easy to say on the phone. The caller checks that nobody has it.
export const linkCode = (name) => `${name.normalize("NFD").replace(/[^A-Za-z ]/g, "").trim().split(" ")[0].toUpperCase().slice(0, 12) || "HR"}${randomCode(3, "23456789")}`;

// Letters and digits that cannot be mistaken for one another
export function randomCode(length, letters = LETTERS) {
  let out = "";
  while (out.length < length) {
    const byte = randomBytes(1)[0];
    if (byte < 256 - (256 % letters.length)) out += letters[byte % letters.length];
  }
  return out;
}
