// Creates the first administrator, or gives a new password to an existing account.
// npm run admin -- name@example.com "First Last"
// With ADMIN_PASSWORD set, uses that password and does not show it.
import { get, nowIso, run } from "../lib/server/db.js";
import { hashPassword, randomCode } from "../lib/server/password.js";

const [email = "", name = "Administrateur"] = process.argv.slice(2).map((a) => a.trim());
if (!/^\S+@\S+\.\S+$/.test(email)) {
  console.error('Utilisation : npm run admin -- nom@exemple.com "Prénom Nom"');
  process.exit(1);
}
const given = process.env.ADMIN_PASSWORD;
if (given && given.length < 10) {
  console.error("Le mot de passe doit avoir au moins 10 caractères.");
  process.exit(1);
}
const password = given || randomCode(14);
const key = email.toLowerCase();
const user = await get("SELECT id FROM users WHERE email = ?", key);
if (user) {
  await run("UPDATE users SET password = ?, role = 'admin', active = 1 WHERE id = ?", await hashPassword(password), user.id);
  await run("DELETE FROM sessions WHERE user_id = ?", user.id);
} else {
  await run("INSERT INTO users (name, email, role, password, created_at) VALUES (?, ?, 'admin', ?, ?)", name, key, await hashPassword(password), nowIso());
}
console.log(`\nAdministrateur : ${key}\nMot de passe : ${given ? "celui que vous avez choisi" : password}\n\nConnexion sur /gestion. Changez ce mot de passe dans « Mon compte ».\n`);
