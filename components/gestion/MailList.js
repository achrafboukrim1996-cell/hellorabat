import { mailsOf } from "@/lib/server/mailbox";
import { Card, moment } from "./ui";

const titles = {
  "agence/reservation": "À l’agence : nouvelle réservation",
  "clients/reservation-confirmee": "Réservation confirmée",
  "clients/paiement-recu": "Paiement reçu",
  "clients/reservation-modifiee": "Réservation modifiée",
  "clients/annulation-client": "Réservation annulée",
  "clients/annulation-hellorabat": "Réservation annulée par HelloRabat",
  "clients/avant-arrivee": "Informations d’arrivée",
  "clients/pendant-sejour": "Pendant le séjour",
  "clients/avant-depart": "Informations de départ",
  "clients/avis-google": "Demande d’avis Google",
  "clients/relance-avis": "Rappel de l’avis Google",
  "affilies/nouvelle-reservation": "À l’apporteur : nouvelle réservation",
  "affilies/reservation-modifiee": "À l’apporteur : commission recalculée",
  "affilies/reservation-annulee": "À l’apporteur : réservation annulée",
  "affilies/ajustement": "À l’apporteur : commission à déduire",
  "affilies/commission-due": "À l’apporteur : commission acquise",
};

// What was written about a booking, and what did not leave
export default async function MailList({ bookingId }) {
  const mails = await mailsOf(bookingId);
  if (!mails.length) return null;
  return (
    <Card side title="E-mails" note="Partis tout seuls. Celui qui échoue est renvoyé automatiquement pendant deux jours.">
      <ul className="g-plain">
        {mails.map((m) => (
          <li key={m.id}>
            <span>{titles[m.event.split(" ")[0]]}{m.recipient && <small className="g-why">{m.recipient}</small>}</span>
            <span className="g-soft">{m.sent_at ? moment(m.sent_at) : m.next_try_at ? "Pas encore parti" : "N’a pas pu partir"}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}
