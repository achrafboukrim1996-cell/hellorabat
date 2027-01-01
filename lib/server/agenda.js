import { addDays, addMonths, hourInRabat, today } from "../dates";
import { staysAround } from "./bookings";
import { everyLine } from "./commissions";
import { all } from "./db";
import { mailArrival, mailDue, mailDuring, mailLeaving, mailMonth, mailReview, mailWelcome } from "./mail";
import { mailReady, retryMails, wasSent } from "./mailbox";

// The e-mails of the day. Called every few minutes by the site itself (instrumentation.js): each one is only ever sent once (mailbox.js).
// Each has a few days to leave, in case the site was stopped, but nothing old is ever caught up.
async function stays(now) {
  for (const b of await staysAround(now)) {
    if (now <= b.check_in) await mailArrival(b);
    // Not on the eve of the departure, which has its own
    else if (now === addDays(b.check_in, 1) && b.nights > 2) await mailDuring(b);
    if (now === addDays(b.check_out, -1)) await mailLeaving(b);
    else if (now > b.check_out && now <= addDays(b.check_out, 3)) await mailReview(b);
    else if (now >= addDays(b.check_out, 5) && (await wasSent(`clients/avis-google ${b.id}`))) await mailReview(b, true);
  }
}

// Whoever became an affiliate without the form of the site, or while no e-mail could leave
async function welcomes(now) {
  const people = await all(
    `SELECT DISTINCT g.user_id AS id FROM affiliation_log g JOIN affiliates a ON a.user_id = g.user_id WHERE g.kind = 'status' AND g.new_value = 'active' AND g.old_value <> 'suspended' AND g.at >= ? AND a.status = 'active'
     AND NOT EXISTS (SELECT 1 FROM mails WHERE user_id = g.user_id AND event LIKE 'affilies/compte-valide %')`,
    addDays(now, -3),
  );
  for (const { id } of people) await mailWelcome(id);
}

async function commissions(now) {
  for (const line of await everyLine()) if (line.state === "due" && line.kind === "booking" && line.amount > 0 && line.check_out >= addDays(now, -3)) await mailDue(line);
}

// Not to whoever joined since: that month was not theirs
async function statements(now) {
  if (now.slice(8) > "03") return;
  const month = addMonths(now, -1).slice(0, 7);
  for (const { id } of await all("SELECT id FROM users WHERE code IS NOT NULL AND active = 1 AND role IN ('commercial', 'courtier') AND created_at < ?", `${now.slice(0, 7)}-01`)) await mailMonth(id, month);
}

let busy = false;
export async function sendDue({ hour = hourInRabat(), now = today() } = {}) {
  if (!mailReady() || busy) return;
  busy = true;
  try {
    await retryMails();
    if (hour < 9 || hour >= 20) return; // nobody is woken up
    await stays(now);
    await welcomes(now);
    await commissions(now);
    await statements(now);
  } finally {
    busy = false;
  }
}
