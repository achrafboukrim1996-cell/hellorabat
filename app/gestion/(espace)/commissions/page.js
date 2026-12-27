import Link from "next/link";
import CommissionSheet from "@/components/gestion/CommissionSheet";
import CommissionTabs from "@/components/gestion/CommissionTabs";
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
  const total = (of) => people.reduce((n, p) => n + of(p), 0);

  return (
    <>
      <Head title="Commissions">
        <Link className="g-link" href="/gestion/affilies/nouveau">Ajouter un affilié</Link>
        <a className="g-link" href="/gestion/export/commissions">Exporter pour Excel</a>
      </Head>
      <CommissionTabs current="" />
      <dl className="g-figures">
        <div><dt>À payer</dt><dd>{centimes(total((p) => Math.max(p.due, 0)))}</dd></div>
        <div><dt>Personnes à payer</dt><dd>{total((p) => (p.due > 0 ? 1 : 0))}</dd></div>
        <div><dt>En attente, séjour à venir</dt><dd>{centimes(total((p) => p.pending))}</dd></div>
        <div><dt>Déjà payé</dt><dd>{centimes(total((p) => p.paid))}</dd></div>
      </dl>
      <p className="g-note">Ouvrez un nom pour voir ses commissions et les marquer comme payées.</p>
      {people.length === 0 ? <Empty>Aucun commercial ni affilié pour l’instant.</Empty> : (
        <div className="g-table is-stack">
          <table>
            <thead><tr><th>Nom</th><th className="is-num">À payer</th><th className="is-num">En attente</th><th className="is-num">Payé</th><th className="is-num">Réservations</th><th className="is-num">Taux</th></tr></thead>
            <tbody>
              {people.map((p) => (
                <tr key={p.id} className={p.active ? "" : "is-off"}>
                  <td className="is-main"><Link href={`/gestion/commissions/${p.id}`}>{p.name}</Link>{!p.active && <Tag tone="off">Inactif</Tag>}<small className="g-why">{roles[p.role]}</small></td>
                  <td className="is-num is-end"><strong>{centimes(p.due)}</strong></td>
                  <td className="is-num" data-label="En attente">{centimes(p.pending)}</td>
                  <td className="is-num" data-label="Payé">{centimes(p.paid)}</td>
                  <td className="is-num" data-label="Réservations">{p.bookings}</td>
                  <td className="is-num" data-label="Taux">{label(pickRate(rates, p.id))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
