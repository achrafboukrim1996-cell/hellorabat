import { requireUser } from "@/lib/server/auth";
import { decimal, rateText } from "@/lib/pricing";
import { listBookings } from "@/lib/server/bookings";
import { csv } from "@/lib/server/csv";
import { today } from "@/lib/dates";

export async function GET(request) {
  const user = await requireUser("bookings");
  const q = new URL(request.url).searchParams;
  const rows = await listBookings({ user, status: q.get("etat") ?? "", month: q.get("mois") ?? "", apartment: Number(q.get("appartement")) || 0 });
  return csv(`reservations-${today()}`, [
    ["Référence", "État", "Appartement", "Arrivée", "Départ", "Nuits", "Voyageurs", "Client", "E-mail", "Téléphone", "Séjour (DH)", "Ménage (DH)", "Total (DH)", "Paiement", "Réglé", "Apporteur", "Taux", "Commission (DH)", "Commission payée le", "Origine", "Créée le"],
    ...rows.map((b) => [
      b.ref, b.status === "confirmed" ? "Confirmée" : "Annulée", b.apartment, b.check_in, b.check_out, b.nights, b.guests, b.guest_name, b.guest_email, b.guest_phone, b.stay_amount, b.cleaning, b.total,
      b.payment === "cash" ? "Espèces" : "Virement", b.paid ? "Oui" : "Non", b.referrer, b.fee_type && rateText(b.fee_type, b.fee_value), decimal(b.fee), b.fee_paid_on, b.source === "site" ? "Site" : "Agence", b.created_at.slice(0, 10),
    ]),
  ]);
}
