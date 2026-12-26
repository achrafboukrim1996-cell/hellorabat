import { today } from "../dates";
import { decimal, rateText } from "../pricing";
import { commissionLines, earned, sumOf } from "./commissions";
import { csv } from "./csv";

export const states = { pending: "En attente", due: "À payer", paid: "Payée", cancelled: "Annulée" };
export const notes = { cancelled: "Réservation annulée après paiement", changed: "Séjour modifié après paiement", moved: "Réservation comptée à quelqu’un d’autre après paiement" };

// The commissions of one person, for Excel. Who may ask for it is checked by the caller.
export async function statementCsv(person) {
  const lines = await commissionLines(person.id);
  const total = (state) => decimal(sumOf(lines, state));
  return csv(`commissions-${person.name.normalize("NFD").replace(/[^A-Za-z0-9]+/g, "-").toLowerCase()}-${today()}`, [
    ["Relevé de commissions", person.name, today()],
    [],
    ["Référence", "Appartement", "Arrivée", "Départ", "Montant du séjour (DH)", "Taux", "Commission (DH)", "État", "Payée le", "Remarque"],
    ...lines.map((l) => [l.ref, l.apartment, l.check_in, l.check_out, l.kind === "booking" ? decimal(l.base) : "", l.kind === "booking" ? rateText(l.rate_type, l.rate_value) : "", decimal(earned(l)), states[l.state], l.paid_on, l.kind === "adjustment" ? notes[l.note] : ""]),
    [],
    ["En attente (DH)", total("pending")],
    ["À payer (DH)", total("due")],
    ["Payé (DH)", total("paid")],
  ]);
}
