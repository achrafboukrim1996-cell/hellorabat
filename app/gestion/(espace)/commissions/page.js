import Link from "next/link";
import CommissionSheet from "@/components/gestion/CommissionSheet";
import { Empty, Head, Tag } from "@/components/gestion/ui";
import { money } from "@/lib/pricing";
import { can, requireUser, roles } from "@/lib/server/auth";
import { commissionTotals, rateLabel } from "@/lib/server/bookings";

export const metadata = { title: "Commissions" };

export default async function Page() {
  const user = await requireUser("commissions");
  if (!can(user, "payouts")) {
    return (
      <>
        <Head title="Mes commissions"><a className="g-link" href={`/gestion/export/commissions/${user.id}`}>Exporter pour Excel</a></Head>
        <CommissionSheet personId={user.id} admin={false} />
      </>
    );
  }
  const people = await commissionTotals();

  return (
    <>
      <Head title="Commissions"><Link className="btn g-btn" href="/gestion/equipe/nouveau?role=courtier">Ajouter un courtier</Link></Head>
      {people.length === 0 ? <Empty>Aucun commercial ni courtier pour l’instant.</Empty> : (
        <div className="g-table">
          <table>
            <thead><tr><th>Nom</th><th>Rôle</th><th className="is-num">Taux</th><th className="is-num">Réservations</th><th className="is-num">À payer</th><th className="is-num">Payé</th></tr></thead>
            <tbody>
              {people.map((p) => (
                <tr key={p.id} className={p.active ? "" : "is-off"}>
                  <td><Link href={`/gestion/commissions/${p.id}`}>{p.name}</Link>{!p.active && <Tag tone="off">Inactif</Tag>}</td>
                  <td>{roles[p.role]}</td>
                  <td className="is-num">{rateLabel(p.rate_type, p.rate_value)}</td>
                  <td className="is-num">{p.bookings}</td>
                  <td className="is-num"><strong>{money(p.due)}</strong></td>
                  <td className="is-num">{money(p.paid)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
