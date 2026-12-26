import Link from "next/link";
import { pay, removeRate, saveRate } from "@/app/gestion/actions";
import { centimes, rateText } from "@/lib/pricing";
import { allRates, commissionLines, earned, ratesOf, sumOf } from "@/lib/server/commissions";
import { all, get } from "@/lib/server/db";
import { clicksOf, linkOf, publicAddress, referralDays } from "@/lib/server/referral";
import { notes, states } from "@/lib/server/statement";
import ActionForm from "./ActionForm";
import ApartmentRates from "./ApartmentRates";
import CopyButton from "./CopyButton";
import { Card, Empty, Rate, Save, Tag, day } from "./ui";

const label = (r) => rateText(r.rate_type, r.rate_value);

function Lines({ lines, admin, pick, past }) {
  return (
    <div className="g-table">
      <table>
        <thead><tr>{pick && <th><span className="g-hidden">Payer</span></th>}<th>Réservation</th><th>Appartement</th><th>Séjour</th><th className="is-num">Montant</th><th className="is-num">Taux</th><th className="is-num">Commission</th>{past && <th>État</th>}</tr></thead>
        <tbody>
          {lines.map((l) => {
            const extra = l.kind === "adjustment";
            return (
              <tr key={l.id} className={l.state === "cancelled" ? "is-off" : ""}>
                {pick && <td>{l.amount > 0 ? <input type="checkbox" name="line" value={l.id} defaultChecked aria-label={`Payer ${l.ref}`} /> : <Tag>Déduite</Tag>}</td>}
                <td>{admin ? <Link href={`/gestion/reservations/${l.booking_id}`}>{l.ref}</Link> : l.ref}{extra && <small className="g-why">{notes[l.note]}</small>}{pick && !extra && !l.guest_paid && <small className="g-why">Le client n’a pas encore réglé</small>}</td>
                <td>{l.apartment}</td>
                <td>{day(l.check_in)}, {l.nights} n.</td>
                <td className="is-num">{!extra && centimes(l.base)}</td>
                <td className="is-num">{!extra && label(l)}</td>
                <td className="is-num"><strong>{centimes(earned(l))}</strong></td>
                {past && <td>{l.state === "paid" ? `${l.amount < 0 ? "Déduite" : "Payée"}, ${day(l.paid_on)}` : l.state === "due" ? "Rien à payer" : states[l.state]}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

// What one person brought and earned. Only an administrator changes rates and marks commissions as paid.
export default async function CommissionSheet({ personId, admin }) {
  const [person, lines, rates, apartments] = await Promise.all([
    get("SELECT id, code, active FROM users WHERE id = ?", personId),
    commissionLines(personId),
    allRates(),
    all("SELECT id, name, slug, status FROM apartments WHERE status <> 'archived' ORDER BY position, id"),
  ]);
  const [{ usual, special }, address, days, clicks] = await Promise.all([ratesOf(personId, apartments), publicAddress(), referralDays(), clicksOf(personId)]);
  const due = lines.filter((l) => l.state === "due" && l.amount);
  const pending = lines.filter((l) => l.state === "pending");
  const past = lines.filter((l) => l.state === "paid" || l.state === "cancelled" || (l.state === "due" && !l.amount));
  const owed = sumOf(lines, "due");
  const own = rates.find((r) => r.user_id === personId && !r.apartment_id);
  const link = linkOf(address, person.code);
  const linkTo = (a) => linkOf(address, person.code, `/appartements/${a.slug}`);

  return (
    <>
      <dl className="g-figures">
        <div><dt>À payer</dt><dd>{centimes(owed)}</dd></div>
        <div><dt>En attente, séjour à venir</dt><dd>{centimes(sumOf(lines, "pending"))}</dd></div>
        <div><dt>Déjà payé</dt><dd>{centimes(sumOf(lines, "paid"))}</dd></div>
        <div><dt>Taux habituel</dt><dd>{label(usual)}</dd></div>
      </dl>

      {person.code && Boolean(person.active) && (
        <Card title={admin ? "Son lien" : "Votre lien"} note={`Un visiteur qui réserve jusqu’à ${days} jour${days > 1 ? "s" : ""} après avoir ouvert ce lien est compté automatiquement. Ouvertures : ${clicks}.`}>
          <p className="g-copy"><code>{link}</code> <CopyButton text={link} /></p>
          <details>
            <summary>Lien vers un appartement précis</summary>
            <ul className="g-plain">{apartments.filter((a) => a.status === "online").map((a) => <li key={a.id}>{a.name} <span className="g-copy"><code>{linkTo(a)}</code> <CopyButton text={linkTo(a)} /></span></li>)}</ul>
          </details>
        </Card>
      )}

      <Card title="À payer" note={owed < 0 ? `Le total est négatif : ${centimes(-owed)} seront déduits des prochaines commissions.` : due.some((l) => l.amount < 0) ? "Les retenues sont déduites automatiquement." : "Les commissions des séjours terminés."}>
        {due.length === 0 ? <Empty>Aucune commission à payer.</Empty> : admin && due.some((l) => l.amount > 0) ? (
          <ActionForm action={pay.bind(null, personId)} ask="Marquer les commissions cochées comme payées ?">
            <Lines lines={due} admin pick />
            <Save>Marquer comme payées</Save>
          </ActionForm>
        ) : <Lines lines={due} admin={admin} />}
      </Card>
      {pending.length > 0 && <Card title="En attente" note="À payer une fois le séjour terminé."><Lines lines={pending} admin={admin} /></Card>}
      {past.length > 0 && <Card title="Payées et annulées"><Lines lines={past} admin={admin} past /></Card>}

      {admin ? (
        <Card title="Taux" note="Un changement s’applique aux prochaines réservations. Celles déjà faites gardent leur taux. La commission se calcule sur le séjour, sans le ménage.">
          <ActionForm action={saveRate.bind(null, personId)} className="g-form"><Rate key={own?.updated_at} rate={own} hint={own ? undefined : `Pas de taux personnel : ${label(usual)} s’applique, le taux par défaut.`} /><Save /></ActionForm>
          {own && <ActionForm action={removeRate.bind(null, personId, null)}><button className="g-link is-danger">Retirer son taux et suivre le taux par défaut</button></ActionForm>}
          <h3>Ses taux par appartement</h3>
          <ApartmentRates userId={personId} rates={rates.filter((r) => r.user_id === personId)} apartments={apartments} />
        </Card>
      ) : special.length > 0 && (
        <Card title="Taux particuliers"><ul className="g-plain">{special.map((r) => <li key={r.id}>{r.name} : <strong>{label(r)}</strong></li>)}</ul></Card>
      )}
    </>
  );
}
