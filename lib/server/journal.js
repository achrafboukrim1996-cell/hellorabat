import { today } from "../dates";
import { statuses } from "./affiliates";
import { all } from "./db";
import { csv } from "./csv";

// Who changed what in the affiliation. The lines are only ever added, by the code that makes the change.
export const kinds = { rate: "Taux", payment: "Paiements", attribution: "Réservations attribuées", status: "Comptes" };
export const readKind = (query) => (typeof query.type === "string" && Object.hasOwn(kinds, query.type) ? query.type : "");

const words = {
  rate: ({ person, apartment }) => [person || apartment ? ["Taux", person && `de ${person}`, apartment && `pour ${apartment}`].filter(Boolean).join(" ") : "Taux par défaut", (v) => v || "Aucun"],
  payment: ({ person }) => [`Paiement à ${person}`, (v) => v],
  attribution: ({ ref }) => [`Réservation ${ref ?? "retirée du site"}`, (v) => v || "Personne"],
  status: ({ person }) => [`Compte de ${person}`, (v) => statuses[v] ?? ""],
};

// Rows { id, at, author, about, before, after, booking_id }, the latest first
export async function journal(kind = "", limit = -1, offset = 0) {
  const rows = await all(
    `SELECT g.*, u.name AS person, a.name AS apartment, b.ref FROM affiliation_log g LEFT JOIN users u ON u.id = g.user_id LEFT JOIN apartments a ON a.id = g.apartment_id LEFT JOIN bookings b ON b.id = g.booking_id
     WHERE ?1 = '' OR g.kind = ?1 ORDER BY g.id DESC LIMIT ?2 OFFSET ?3`,
    kind, limit, offset,
  );
  return rows.map((r) => {
    const [about, say] = words[r.kind](r);
    return { id: r.id, at: r.at, author: r.author, booking_id: r.booking_id, about, before: say(r.old_value), after: say(r.new_value) };
  });
}

export async function journalFile(query) {
  const rows = await journal(readKind(query));
  const time = new Intl.DateTimeFormat("sv-SE", { dateStyle: "short", timeStyle: "short", timeZone: "Africa/Casablanca" });
  return csv(`journal-affiliation-${today()}`, [["Date", "Qui", "Quoi", "Avant", "Après"], ...rows.map((r) => [time.format(new Date(r.at)), r.author, r.about, r.before, r.after])]);
}
