import { addDays, addMonths, hourInRabat, today } from "../dates";
import { staysAround } from "./bookings";
import { everyLine } from "./commissions";
import { all } from "./db";
import { mailArrival, mailDue, mailDuring, mailLeaving, mailMonth, mailReview } from "./mail";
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

async function commissions(now) {
  for (const line of await everyLine()) if (line.state === "due" && line.kind === "booking" && line.amount > 0 && line.check_out >= addDays(now, -3)) await mailDue(line);
}

async function statements(now) {
  if (now.slice(8) > "03") return;
  const month = addMonths(now, -1).slice(0, 7);
  for (const { id } of await all("SELECT id FROM users WHERE code IS NOT NULL AND active = 1 AND role IN ('commercial', 'courtier')")) await mailMonth(id, month);
}

let busy = false;
export async function sendDue({ hour = hourInRabat(), now = today() } = {}) {
  if (!mailReady() || busy) return;
  busy = true;
  try {
    await retryMails();
    if (hour < 9 || hour >= 20) return; // nobody is woken up
    await stays(now);
    await commissions(now);
    await statements(now);
  } finally {
    busy = false;
  }
}
