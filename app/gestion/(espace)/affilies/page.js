import Link from "next/link";
import ButtonLink from "@/components/ButtonLink";
import AffiliateButtons from "@/components/gestion/AffiliateButtons";
import { Card, Empty, Head, Tag, moment } from "@/components/gestion/ui";
import { pickRate, rateText } from "@/lib/pricing";
import { listAffiliates, statuses } from "@/lib/server/affiliates";
import { requireUser } from "@/lib/server/auth";
import { allRates } from "@/lib/server/commissions";

export const metadata = { title: "Affiliés" };

export default async function Page() {
  await requireUser("affiliates");
  const [people, rates] = await Promise.all([listAffiliates(), allRates()]);
  const label = ({ rate_type, rate_value }) => rateText(rate_type, rate_value);
  const [waiting, others] = [people.filter((p) => p.status === "pending"), people.filter((p) => p.status !== "pending")];
  return (
    <>
      <Head title="Affiliés"><ButtonLink className="btn g-btn" href="/gestion/affilies/nouveau">Ajouter un affilié</ButtonLink></Head>
      {waiting.length > 0 && (
        <Card title="Demandes à valider">
          <ul className="g-plain">
            {waiting.map((p) => (
              <li key={p.id}>
                <div>
                  <Link className="g-link" href={`/gestion/affilies/${p.id}`}>{p.name}</Link>{!p.email_verified_at && <Tag>E-mail pas encore confirmé</Tag>}
                  <p className="g-soft">{p.city}, {p.phone}, le {moment(p.created_at)}</p>
                </div>
                <AffiliateButtons person={p} />
              </li>
            ))}
          </ul>
        </Card>
      )}
      {others.length === 0 ? <Empty>{waiting.length ? "Aucun autre affilié pour l’instant." : "Aucun affilié pour l’instant. Ajoutez-en un, ou partagez la page « Devenir affilié » du site."}</Empty> : (
        <div className="g-table is-stack">
          <table>
            <thead><tr><th>Nom</th><th>Statut</th><th>Code</th><th className="is-num">Taux</th><th>Ville</th><th>Téléphone</th></tr></thead>
            <tbody>
              {others.map((p) => (
                <tr key={p.id} className={p.status === "active" ? "" : "is-off"}>
                  <td className="is-main"><Link href={`/gestion/affilies/${p.id}`}>{p.name}</Link></td>
                  <td className="is-end"><Tag tone={p.status === "active" ? "good" : "off"}>{statuses[p.status]}</Tag></td>
                  <td data-label="Code">{p.code}</td>
                  <td className="is-num" data-label="Taux">{label(pickRate(rates, p.id))}</td>
                  <td>{p.city}</td>
                  <td>{p.phone}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
