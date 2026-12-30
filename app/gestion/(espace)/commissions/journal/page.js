import Link from "next/link";
import AutoForm from "@/components/gestion/AutoForm";
import CommissionTabs from "@/components/gestion/CommissionTabs";
import Icon from "@/components/gestion/Icon";
import { Empty, Head, Select, moment } from "@/components/gestion/ui";
import { requireUser } from "@/lib/server/auth";
import { journal, kinds, readKind } from "@/lib/server/journal";

export const metadata = { title: "Journal des commissions" };

const SIZE = 100;

export default async function Page({ searchParams }) {
  await requireUser("payouts");
  const q = await searchParams;
  const [kind, page] = [readKind(q), Math.min(10000, Math.max(1, Math.trunc(Number(q.page)) || 1))];
  const rows = await journal(kind, SIZE + 1, (page - 1) * SIZE);
  const to = (n) => `?${new URLSearchParams({ type: kind, page: n })}`;

  return (
    <>
      <Head title="Journal">
        <a className="g-link" href={`/gestion/export/commissions?${new URLSearchParams({ vue: "journal", type: kind })}`}>Exporter pour Excel</a>
      </Head>
      <CommissionTabs current="/journal" />
      <AutoForm className="g-filters">
        <Select label="Afficher" name="type" defaultValue={kind} options={[["", "Tout"], ...Object.entries(kinds)]} />
        <noscript><button className="g-link">Filtrer</button></noscript>
      </AutoForm>
      <p className="g-note">Chaque changement est noté ici tout seul, avec son auteur. Rien ne peut être modifié ni effacé.</p>
      {rows.length === 0 ? <Empty icon="history">Rien pour l’instant.</Empty> : (
        <div className="g-table is-stack">
          <table>
            <thead><tr><th>Date</th><th>Qui</th><th>Quoi</th><th>Avant</th><th>Après</th></tr></thead>
            <tbody>
              {rows.slice(0, SIZE).map((r) => (
                <tr key={r.id}>
                  <td>{moment(r.at)}</td>
                  <td>{r.author}</td>
                  <td className="is-wrap is-main">{r.booking_id ? <Link href={`/gestion/reservations/${r.booking_id}`}>{r.about}</Link> : r.about}</td>
                  <td className="is-wrap" data-label="Avant">{r.before}</td>
                  <td className="is-wrap" data-label="Après"><strong>{r.after}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="g-pages">
        {page > 1 && <Link className="g-chip" href={to(page - 1)}><Icon name="back" />Plus récent</Link>}
        {rows.length > SIZE && <Link className="g-chip" href={to(page + 1)}>Plus ancien<Icon name="next" /></Link>}
      </p>
    </>
  );
}
