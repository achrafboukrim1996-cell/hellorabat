import Link from "next/link";
import ButtonLink from "@/components/ButtonLink";
import { Empty, Head, Tag } from "@/components/gestion/ui";
import { centimes, pickRate, rateText } from "@/lib/pricing";
import { listAffiliates, statuses } from "@/lib/server/affiliates";
import { requireUser } from "@/lib/server/auth";
import { allRates, commissionTotals } from "@/lib/server/commissions";

export const metadata = { title: "Affiliés" };

const none = { bookings: 0, due: 0, pending: 0, paid: 0 };

export default async function Page() {
  await requireUser("affiliates");
  const [list, rates, totals] = await Promise.all([listAffiliates(), allRates(), commissionTotals()]);
  const label = ({ rate_type, rate_value }) => rateText(rate_type, rate_value);
  // The active ones first, then whoever earned the most
  const people = list
    .map((p) => ({ ...(totals.find((t) => t.id === p.id) ?? none), ...p }))
    .map((p) => ({ ...p, earned: p.due + p.paid, active: p.status === "active" }))
    .sort((a, b) => b.active - a.active || b.earned - a.earned || b.pending - a.pending);
  const total = (of) => people.reduce((n, p) => n + of(p), 0);
  return (
    <>
      <Head title="Affiliés"><ButtonLink className="btn g-btn" href="/gestion/affilies/nouveau">Ajouter un affilié</ButtonLink></Head>
      <p className="g-note">Toute personne qui s’inscrit sur la page <Link className="g-link" href="/devenir-affilie" target="_blank">Devenir affilié</Link> est active tout de suite, avec le taux par défaut : <strong>{label(pickRate(rates))}</strong>. <Link className="g-link" href="/gestion/commissions/taux">Changer ce taux</Link></p>
      {people.length === 0 ? <Empty icon="affiliates">Aucun affilié pour l’instant.</Empty> : (
        <>
          <dl className="g-figures">
            <div><dt>Affiliés actifs</dt><dd>{total((p) => (p.active ? 1 : 0))}</dd></div>
            <div><dt>Réservations</dt><dd>{total((p) => p.bookings)}</dd></div>
            <div><dt>Commissions acquises</dt><dd>{centimes(total((p) => p.earned))}</dd></div>
            <div><dt>En attente, séjour à venir</dt><dd>{centimes(total((p) => p.pending))}</dd></div>
          </dl>
          <div className="g-table is-stack">
            <table>
              <thead><tr><th>Nom</th><th>Statut</th><th className="is-num">Taux</th><th className="is-num">Réservations</th><th className="is-num">Total acquis</th><th className="is-num">En attente</th><th>Téléphone</th></tr></thead>
              <tbody>
                {people.map((p) => (
                  <tr key={p.id} className={p.active ? "" : "is-off"}>
                    <td className="is-main"><Link href={`/gestion/affilies/${p.id}`}>{p.name}</Link></td>
                    <td className="is-end"><Tag tone={p.active ? "good" : "off"}>{statuses[p.status]}</Tag></td>
                    <td className="is-num" data-label="Taux">{label(pickRate(rates, p.id))}</td>
                    <td className="is-num" data-label="Réservations">{p.bookings}</td>
                    <td className="is-num" data-label="Total acquis"><strong>{centimes(p.earned)}</strong></td>
                    <td className="is-num" data-label="En attente">{centimes(p.pending)}</td>
                    <td data-label="Téléphone">{p.phone}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  );
}
