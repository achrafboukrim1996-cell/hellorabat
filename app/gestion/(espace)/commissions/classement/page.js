import Link from "next/link";
import AutoForm from "@/components/gestion/AutoForm";
import CommissionTabs from "@/components/gestion/CommissionTabs";
import { Empty, Head, Select, Tag, capital } from "@/components/gestion/ui";
import { centimes } from "@/lib/pricing";
import { requireUser, roles } from "@/lib/server/auth";
import { everyLine, ranking } from "@/lib/server/commissions";
import { periodsOf, readRanking } from "@/lib/server/statement";

export const metadata = { title: "Classement" };

export default async function Page({ searchParams }) {
  await requireUser("payouts");
  const [filter, lines] = [readRanking(await searchParams), await everyLine()];
  const people = await ranking(lines, filter);
  const total = (name) => people.reduce((n, p) => n + p[name], 0);
  const best = Math.max(...people.map((p) => p.turnover), 1);

  return (
    <>
      <Head title="Classement">
        <a className="g-link" href={`/gestion/export/commissions?${new URLSearchParams({ vue: "classement", periode: filter.period, role: filter.role })}`}>Exporter pour Excel</a>
      </Head>
      <CommissionTabs current="/classement" />
      <AutoForm className="g-filters">
        <Select label="Période" name="periode" defaultValue={filter.period} options={[["", "Toutes les dates"], ...periodsOf(lines, filter.period, "fr-FR").map(([value, text]) => [value, capital(text)])]} />
        <Select label="Qui" name="role" defaultValue={filter.role} options={[["", "Tout le monde"], ["courtier", "Affiliés"], ["commercial", "Commerciaux"]]} />
        <noscript><button className="g-link">Filtrer</button></noscript>
      </AutoForm>
      <dl className="g-figures">
        <div><dt>Chiffre d’affaires apporté</dt><dd>{centimes(total("turnover"))}</dd></div>
        <div><dt>Réservations</dt><dd>{total("count")}</dd></div>
        <div><dt>Commissions</dt><dd>{centimes(total("commissions"))}</dd></div>
        <div><dt>Ouvertures des liens</dt><dd>{total("clicks")}</dd></div>
      </dl>
      <p className="g-note">Le chiffre d’affaires est le prix des séjours, sans le ménage. Un séjour compte dans le mois du départ, une ouverture de lien le jour où elle a lieu.</p>
      {people.length === 0 ? <Empty icon="commissions">Personne à classer.</Empty> : (
        <div className="g-table g-rank is-stack">
          <table>
            <thead><tr><th className="is-num">Rang</th><th>Nom</th><th className="g-share"><span className="g-hidden">Part du premier</span></th><th className="is-num">Ouvertures du lien</th><th className="is-num">Réservations</th><th className="is-num">Commissions</th><th className="is-num">Chiffre d’affaires</th></tr></thead>
            <tbody>
              {people.map((p) => (
                <tr key={p.id} className={p.active ? "" : "is-off"}>
                  <td className="is-num is-start">{p.rank ? <strong>{p.rank}</strong> : "–"}</td>
                  <td className="is-main"><Link href={`/gestion/commissions/${p.id}`}>{p.name}</Link>{!p.active && <Tag tone="off">Inactif</Tag>}<small className="g-why">{roles[p.role]}</small></td>
                  <td className="g-share" aria-hidden="true"><i className="g-part" style={{ "--part": p.turnover / best }} /></td>
                  <td className="is-num" data-label="Ouvertures du lien">{p.clicks}</td>
                  <td className="is-num" data-label="Réservations">{p.count}</td>
                  <td className="is-num" data-label="Commissions">{centimes(p.commissions)}</td>
                  <td className="is-num is-end"><strong>{centimes(p.turnover)}</strong></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
