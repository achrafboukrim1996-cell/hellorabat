import { can, requireUser } from "@/lib/server/auth";
import { commissionLines, rateLabel } from "@/lib/server/bookings";
import { csv } from "@/lib/server/csv";
import { get } from "@/lib/server/db";
import { today } from "@/lib/dates";

export async function GET(_, { params }) {
  const user = await requireUser("commissions");
  const id = Number((await params).id) || 0;
  if (id !== user.id && !can(user, "payouts")) return new Response("Accès refusé", { status: 403 });
  const person = await get("SELECT name FROM users WHERE id = ?", id);
  if (!person) return new Response("Introuvable", { status: 404 });
  const lines = await commissionLines(id);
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
