import Link from "next/link";
import { removeRate, saveRate } from "@/app/gestion/actions";
import ActionForm from "@/components/gestion/ActionForm";
import ApartmentRates from "@/components/gestion/ApartmentRates";
import CommissionTabs from "@/components/gestion/CommissionTabs";
import { Card, Empty, Head, Rate, Save } from "@/components/gestion/ui";
import { pickRate, rateText } from "@/lib/pricing";
import { requireUser } from "@/lib/server/auth";
import { allRates } from "@/lib/server/commissions";
import { all } from "@/lib/server/db";

export const metadata = { title: "Taux de commission" };

const label = (r) => rateText(r.rate_type, r.rate_value);

export default async function Page() {
  await requireUser("payouts");
  const [rates, apartments, people] = await Promise.all([
    allRates(),
    all("SELECT id, name FROM apartments WHERE status <> 'archived' ORDER BY position, id"),
    all("SELECT id, name FROM users WHERE role IN ('commercial', 'courtier') AND active = 1 ORDER BY name"),
  ]);
  const usual = rates.find((r) => !r.user_id && !r.apartment_id);
  return (
    <>
      <Head title="Taux de commission" />
      <CommissionTabs current="/taux" />
      <Card side title="Taux par défaut" note="Pour toutes les personnes et tous les appartements qui n’ont pas leur propre taux. La commission se calcule sur le séjour, sans le ménage.">
        <ActionForm action={saveRate.bind(null, null)} className="g-form"><Rate key={usual?.updated_at} rate={usual} hint={usual ? undefined : "Pas encore réglé : sans autre taux, la commission est de 0 %."} /><Save /></ActionForm>
        {usual && <ActionForm action={removeRate.bind(null, null, null)}><button className="g-link is-danger">Retirer le taux par défaut</button></ActionForm>}
      </Card>
      <Card side title="Taux par appartement" note="Pour les personnes sans taux personnel.">
        <ApartmentRates rates={rates.filter((r) => !r.user_id)} apartments={apartments} />
      </Card>
      <Card side title="Taux par personne" note="Ouvrez une personne pour changer son taux, ou lui en donner un pour un seul appartement.">
        {people.length === 0 ? <Empty>Aucun commercial ni affilié pour l’instant.</Empty> : (
          <ul className="g-plain">
            {people.map((p) => (
              <li key={p.id}>
                <Link className="g-link" href={`/gestion/commissions/${p.id}`}>{p.name}</Link>
                <span>{rates.some((r) => r.user_id === p.id && !r.apartment_id) ? <strong>{label(pickRate(rates, p.id))}</strong> : <span className="g-soft">Taux par défaut</span>}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card side title="Quel taux s’applique ?">
        <ol className="g-steps">
          <li>Le taux de la personne pour cet appartement.</li>
          <li>Sinon, le taux de la personne.</li>
          <li>Sinon, le taux de l’appartement.</li>
          <li>Sinon, le taux par défaut.</li>
        </ol>
        <p className="g-note">Le taux est inscrit dans la réservation le jour où elle est faite. Le changer ensuite ne touche pas aux réservations déjà faites.</p>
      </Card>
    </>
  );
}
