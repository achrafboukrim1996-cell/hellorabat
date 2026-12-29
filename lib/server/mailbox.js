import nodemailer from "nodemailer";
import { today } from "../dates";
import { all, get, nowIso, run } from "./db";

// SMTP_URL and MAIL_FROM come from .env.local. Without them the site works, but nobody receives an e-mail.
export const mailReady = () => Boolean(process.env.SMTP_URL && process.env.MAIL_FROM);

// Gives the error, or null when the mail server took the message
async function attempt(message) {
  try {
    const transport = nodemailer.createTransport(process.env.SMTP_URL, { connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 12000 });
    await transport.sendMail({ from: process.env.MAIL_FROM, ...message });
    return null;
  } catch (error) {
    console.error("E-mail:", error.message);
    return error;
  }
}

// The address does not exist, or refuses us: trying again would change nothing
const refused = (error) => error.responseCode >= 550 && error.responseCode < 560;

// For the links that open an account or change a password: they are secrets, so they are never written down, only tried twice
export async function sendNow(message) {
  if (!mailReady() || !message.to) return false;
  const error = await attempt(message);
  if (!error || refused(error)) return !error;
  await new Promise((resolve) => setTimeout(resolve, 4000));
  return !(await attempt(message));
}

/* ---------- the journal: every other e-mail is written down first, then sent, and sent again if it did not leave ---------- */

const WAITS = [10, 60, 240, 720, 1440]; // minutes before each new try
async function deliver(id) {
  const mail = await get("SELECT * FROM mails WHERE id = ?", id);
  const wait = WAITS[mail.tries];
  // Whoever writes the new number of tries first is the only one to send it, even with two copies of the site running
  const { changes } = await run("UPDATE mails SET tries = tries + 1, next_try_at = ? WHERE id = ? AND tries = ? AND next_try_at IS NOT NULL", wait ? new Date(Date.now() + wait * 60000).toISOString() : null, id, mail.tries);
  if (!changes) return false;
  const error = await attempt({ to: mail.recipient, ...JSON.parse(mail.message) });
  if (!error || !wait || refused(error)) await run("UPDATE mails SET sent_at = ?, error = ?, next_try_at = NULL, message = '' WHERE id = ?", error ? null : nowIso(), error?.message ?? "", id);
  else await run("UPDATE mails SET error = ? WHERE id = ?", error.message, id);
  return !error;
}

// `event` is told once, whatever the number of calls. `build` gives the message, and is only called when it is needed.
// After the day `until`, it would come too late: it is not sent any more. Tells whether the message has just left.
export async function post({ event, to, replyTo, booking = null, user = null, until = null }, build) {
  if (!mailReady() || !to || (await get("SELECT 1 FROM mails WHERE event = ?", event))) return false;
  let message;
  try {
    message = await build();
  } catch (error) {
    console.error("E-mail:", error.message);
    return false;
  }
  const { changes, lastInsertRowid } = await run(
    "INSERT INTO mails (event, booking_id, user_id, recipient, message, next_try_at, until, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (event) DO NOTHING",
    event, booking, user, to, JSON.stringify({ replyTo: replyTo || undefined, ...message }), nowIso(), until, nowIso(),
  );
  return changes ? deliver(lastInsertRowid) : false;
}

export async function retryMails() {
  await run("UPDATE mails SET next_try_at = NULL, message = '' WHERE next_try_at IS NOT NULL AND until < ?", today());
  for (const { id } of await all("SELECT id FROM mails WHERE next_try_at <= ? ORDER BY id LIMIT 50", nowIso())) await deliver(id);
}

// The booking is cancelled: what was still waiting to leave is no longer true. The agency's own notice stays.
export const forgetWaiting = (bookingId) => run("UPDATE mails SET next_try_at = NULL, message = '' WHERE booking_id = ? AND next_try_at IS NOT NULL AND event NOT LIKE 'agence/%'", bookingId);

export const wasSent = async (event) => Boolean(await get("SELECT 1 FROM mails WHERE event = ? AND sent_at IS NOT NULL", event));
// What was given up because it had become useless is not worth showing
export const mailsOf = (bookingId) => all("SELECT id, event, recipient, next_try_at, sent_at, created_at FROM mails WHERE booking_id = ? AND (sent_at IS NOT NULL OR next_try_at IS NOT NULL OR error <> '') ORDER BY id DESC", bookingId);
