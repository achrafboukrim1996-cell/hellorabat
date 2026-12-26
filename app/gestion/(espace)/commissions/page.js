import Link from "next/link";
import CommissionSheet from "@/components/gestion/CommissionSheet";
import { Empty, Head, Tag } from "@/components/gestion/ui";
import { centimes, pickRate, rateText } from "@/lib/pricing";
import { can, requireUser, roles } from "@/lib/server/auth";
import { allRates, commissionTotals } from "@/lib/server/commissions";

export const metadata = { title: "Commissions" };

export default async function Page() {
  const user = await requireUser("commissions");
  if (!can(user, "payouts")) {
    return (
      <>
        <Head title="Mes commissions">
          <a className="g-link" href={`/gestion/export/commissions/${user.id}?format=pdf`}>Relevé PDF</a>
          <a className="g-link" href={`/gestion/export/commissions/${user.id}`}>Exporter pour Excel</a>
        </Head>
        <CommissionSheet personId={user.id} admin={false} />
      </>
    );
  }
  const [people, rates] = await Promise.all([commissionTotals(), allRates()]);
  const label = ({ rate_type, rate_value }) => rateText(rate_type, rate_value);

  return (
    <>
      <Head title="Commissions">
        <Link className="g-link" href="/gestion/affilies/nouveau">Ajouter un affilié</Link>
        <Link className="btn g-btn" href="/gestion/commissions/taux">Régler les taux</Link>
      </Head>
      {people.length === 0 ? <Empty>Aucun commercial ni affilié pour l’instant.</Empty> : (
        <div className="g-table">
          <table>
            <thead><tr><th>Nom</th><th>Rôle</th><th className="is-num">Taux</th><th className="is-num">Réservations</th><th className="is-num">À payer</th><th className="is-num">En attente</th><th className="is-num">Payé</th></tr></thead>
            <tbody>
              {people.map((p) => (
                <tr key={p.id} className={p.active ? "" : "is-off"}>
                  <td><Link href={`/gestion/commissions/${p.id}`}>{p.name}</Link>{!p.active && <Tag tone="off">Inactif</Tag>}</td>
                  <td>{roles[p.role]}</td>
                  <td className="is-num">{label(pickRate(rates, p.id))}</td>
                  <td className="is-num">{p.bookings}</td>
                  <td className="is-num"><strong>{centimes(p.due)}</strong></td>
                  <td className="is-num">{centimes(p.pending)}</td>
                  <td className="is-num">{centimes(p.paid)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
