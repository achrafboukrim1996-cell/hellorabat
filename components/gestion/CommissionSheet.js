import Link from "next/link";
import { editPayment, pay, removeRate, saveRate } from "@/app/gestion/actions";
import { today } from "@/lib/dates";
import { centimes, rateText } from "@/lib/pricing";
import { showBank } from "@/lib/server/affiliates";
import { allRates, commissionLines, earned, meansOf, methods, paymentsTo, ratesOf, sumOf } from "@/lib/server/commissions";
import { all, get } from "@/lib/server/db";
import { clicksOf, linkOf, publicAddress, referralDays } from "@/lib/server/referral";
import { notes, states } from "@/lib/server/statement";
import ActionForm from "./ActionForm";
import ApartmentRates from "./ApartmentRates";
import CopyButton from "./CopyButton";
import PayTotal from "./PayTotal";
import { Card, Empty, Field, Rate, Save, Select, Tag, day } from "./ui";

const label = (r) => rateText(r.rate_type, r.rate_value);

function Lines({ lines, admin, pick, past }) {
  return (
    <div className="g-table is-stack">
      <table>
        <thead><tr>{pick && <th><span className="g-hidden">Payer</span></th>}<th>Réservation</th><th>Appartement</th><th>Séjour</th><th className="is-num">Montant</th><th className="is-num">Taux</th><th className="is-num">Commission</th>{past && <th>État</th>}</tr></thead>
        <tbody>
          {lines.map((l) => {
            const extra = l.kind === "adjustment";
            return (
              <tr key={l.id} className={l.state === "cancelled" ? "is-off" : ""}>
                {pick && <td className="is-start">{l.amount > 0 ? <input type="checkbox" name="line" value={l.id} defaultChecked aria-label={`Payer ${l.ref}`} /> : <Tag>Déduite</Tag>}</td>}
                <td className="is-main">{admin ? <Link href={`/gestion/reservations/${l.booking_id}`}>{l.ref}</Link> : l.ref}{extra && <small className="g-why">{notes[l.note]}</small>}{pick && !extra && !l.guest_paid && <small className="g-why">Le client n’a pas encore réglé</small>}</td>
                <td>{l.apartment}</td>
                <td>{day(l.check_in)}, {l.nights} n.</td>
                <td className="is-num" data-label="Montant">{!extra && centimes(l.base)}</td>
                <td className="is-num" data-label="Taux">{!extra && label(l)}</td>
                <td className="is-num is-end"><strong>{centimes(earned(l))}</strong></td>
                {past && <td>{l.state === "paid" ? `${l.amount < 0 ? "Déduite" : "Payée"}, ${day(l.paid_on)}` : states[l.state]}</td>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const Means = ({ paid_on, method, reference }) => (
  <>
    <Field label="Date du paiement" type="date" name="paid_on" defaultValue={paid_on} min="2020-01-01" max={today()} required />
    <Select label="Mode de paiement" name="method" defaultValue={method} options={[...(method ? [] : [["", "Choisissez"]]), ...Object.entries(methods)]} />
    <Field label="Référence" name="reference" defaultValue={reference} maxLength={60} autoComplete="off" hint="Facultatif : le numéro du virement ou du chèque." />
  </>
);

function Payments({ payments, lines, admin }) {
  return (
    <ul className="g-plain g-payments">
      {payments.map((p) => (
        <li key={p.id}>
          <div>
            <strong>{day(p.paid_on)}</strong>
            {meansOf(p) && <p>{meansOf(p)}</p>}
            <p className="g-soft">{lines.filter((l) => l.payment_id === p.id).map((l, i) => <span key={l.id}>{i > 0 && ", "}<span className="g-ref">{l.ref}</span></span>)}</p>
          </div>
          <strong>{centimes(p.amount)}</strong>
          {admin && (
            <details>
              <summary>Corriger</summary>
              <ActionForm action={editPayment.bind(null, p.id)} className="g-form is-tight"><Means {...p} /><Save /></ActionForm>
            </details>
          )}
        </li>
      ))}
    </ul>
  );
}

// What one person brought and earned. Only an administrator changes rates and marks commissions as paid.
export default async function CommissionSheet({ personId, admin }) {
  const [person, lines, payments, rates, apartments] = await Promise.all([
    get("SELECT u.id, u.code, u.active, a.bank FROM users u LEFT JOIN affiliates a ON a.user_id = u.id WHERE u.id = ?", personId),
    commissionLines(personId),
    paymentsTo(personId),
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
  const paid = sumOf(lines, "paid");

  return (
    <>
      <dl className="g-figures">
        <div><dt>Total acquis</dt><dd>{centimes(owed + paid)}</dd></div>
        <div><dt>En attente, séjour à venir</dt><dd>{centimes(sumOf(lines, "pending"))}</dd></div>
        <div><dt>Paiements notés</dt><dd>{centimes(paid)}</dd></div>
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

      <Card title="Acquises" note={owed < 0 ? `Le total est négatif : ${centimes(-owed)} sont à déduire des prochaines commissions.` : "Les commissions des séjours terminés. Elles sont acquises toutes seules."}>
        {due.length ? <Lines lines={due} admin={admin} /> : <Empty>{payments.length ? "Rien de plus que les paiements notés plus bas." : "Aucune commission acquise pour l’instant."}</Empty>}
        {/* The form stays when everything is paid, to keep the answer in view. The fields start again after each payment. */}
        {admin && (due.some((l) => l.amount > 0) || payments.length > 0) && (
          <details className="g-more">
            <summary>Noter un paiement (facultatif)</summary>
            <p className="g-note">Vous réglez cette personne en dehors du site. Le noter ici garde une trace et le lui montre dans son espace.</p>
            <ActionForm action={pay.bind(null, personId)} ask="Noter les commissions cochées comme payées ?">
              {due.some((l) => l.amount > 0) ? (
                <>
                  <Lines lines={due} admin pick />
                  <div key={payments[0]?.id} className="g-form is-tight g-means"><Means paid_on={today()} method={payments[0]?.method || (person.bank ? "transfer" : "cash")} /></div>
                  {person.bank && <p className="g-copy g-bank">Son RIB <code>{showBank(person.bank)}</code> <CopyButton text={person.bank} label="Copier le RIB" /></p>}
                  <PayTotal lines={due} />
                  <Save>Noter le paiement</Save>
                </>
              ) : <Empty>Aucune commission à noter.</Empty>}
            </ActionForm>
          </details>
        )}
      </Card>
      {payments.length > 0 && <Card title="Paiements notés"><Payments payments={payments} lines={lines} admin={admin} /></Card>}
      {pending.length > 0 && <Card title="En attente" note="Acquises une fois le séjour terminé."><Lines lines={pending} admin={admin} /></Card>}
      {past.length > 0 && <Card title="Payées et annulées"><Lines lines={past} admin={admin} past /></Card>}

      {admin ? (
        <Card side title="Taux" note="Un changement s’applique aux prochaines réservations. Celles déjà faites gardent leur taux. La commission se calcule sur le séjour, sans le ménage.">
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
