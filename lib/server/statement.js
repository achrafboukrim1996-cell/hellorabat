import { today } from "../dates";
import { commissionLines, rateLabel } from "./bookings";
import { csv } from "./csv";

// The commissions of one person, for Excel. Who may ask for it is checked by the caller.
export async function statementCsv(person) {
  const lines = await commissionLines(person.id);
  const sum = (paid) => lines.filter((b) => Boolean(b.commission_paid_at) === paid).reduce((n, b) => n + b.commission, 0);
  return csv(`commissions-${person.name.normalize("NFD").replace(/[^A-Za-z0-9]+/g, "-").toLowerCase()}-${today()}`, [
    ["Relevé de commissions", person.name, today()],
    [],
    ["Référence", "Appartement", "Arrivée", "Départ", "Montant du séjour (DH)", "Taux", "Commission (DH)", "Payée le"],
    ...lines.map((b) => [b.ref, b.apartment, b.check_in, b.check_out, b.stay_amount, rateLabel(b.rate_type, b.rate_value), b.commission, b.commission_paid_at?.slice(0, 10)]),
    [],
    ["À payer (DH)", sum(false)],
    ["Payé (DH)", sum(true)],
  ]);
}
