import { all } from "./db";

// Tasks between two days, plus the older ones nobody has finished. Staff only see theirs and those not given to anyone.
export function listTasks(user, from, to) {
  const mine = user.role === "admin" ? "" : "AND (t.user_id IS NULL OR t.user_id = ?)";
  return all(
    `SELECT t.*, a.name AS apartment, a.address, b.ref, b.guest_name, b.guest_phone, b.guests, b.total, b.paid, b.payment, p.name AS person, d.name AS done_name
     FROM tasks t LEFT JOIN apartments a ON a.id = t.apartment_id LEFT JOIN bookings b ON b.id = t.booking_id LEFT JOIN users p ON p.id = t.user_id LEFT JOIN users d ON d.id = t.done_by
     WHERE ((t.day >= ? AND t.day <= ?) OR (t.day < ? AND t.done_at IS NULL)) ${mine}
     ORDER BY t.day, CASE t.kind WHEN 'departure' THEN 1 WHEN 'cleaning' THEN 2 WHEN 'arrival' THEN 3 ELSE 4 END, t.id`,
    from, to, from, ...(mine ? [user.id] : []),
  );
}

export const taskStaff = () => all("SELECT id, name FROM users WHERE active = 1 AND role IN ('admin', 'accueil') ORDER BY name");
