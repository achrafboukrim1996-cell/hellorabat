import { headers } from "next/headers";
import Link from "next/link";
import { deleteApartmentRate, pay, saveApartmentRate, saveRate } from "@/app/gestion/actions";
import { money } from "@/lib/pricing";
import { commissionLines, rateLabel } from "@/lib/server/bookings";
import { all, get } from "@/lib/server/db";
import { site } from "@/lib/site";
import ActionForm from "./ActionForm";
import CopyButton from "./CopyButton";
import { Card, Empty, Rate, Save, Select, Tag, day } from "./ui";

// The address people really use, unless the public one is set
export async function publicAddress() {
  const h = await headers();
  return site.url || process.env.NEXT_PUBLIC_SITE_URL || `${h.get("x-forwarded-proto") ?? "http"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
}

// What one person brought and earned. Only an administrator changes rates and marks commissions as paid.
export default async function CommissionSheet({ personId, admin }) {
  const [person, lines, rates, apartments] = await Promise.all([
    get("SELECT * FROM users WHERE id = ?", personId),
    commissionLines(personId),
    all("SELECT r.*, a.name FROM apartment_rates r JOIN apartments a ON a.id = r.apartment_id WHERE r.user_id = ? ORDER BY a.name", personId),
    all("SELECT id, name, slug, status FROM apartments WHERE status <> 'archived' ORDER BY position, id"),
  ]);
  const due = lines.filter((b) => !b.commission_paid_at);
  const paid = lines.filter((b) => b.commission_paid_at);
  const sum = (list) => list.reduce((n, b) => n + b.commission, 0);
  const link = `${await publicAddress()}/r/${person.code}`;

  const table = (rows, pick) => (
    <div className="g-table">
      <table>
        <thead><tr>{pick && <th><span className="g-hidden">Payer</span></th>}<th>Réservation</th><th>Appartement</th><th>Séjour</th><th className="is-num">Montant</th><th className="is-num">Taux</th><th className="is-num">Commission</th>{!pick && <th>Payée le</th>}</tr></thead>
        <tbody>
          {rows.map((b) => (
            <tr key={b.id}>
              {pick && <td><input type="checkbox" name="booking" value={b.id} defaultChecked aria-label={`Payer ${b.ref}`} /></td>}
              <td>{admin ? <Link href={`/gestion/reservations/${b.id}`}>{b.ref}</Link> : b.ref}{b.status === "cancelled" && <Tag tone="off">Annulée</Tag>}</td>
              <td>{b.apartment}</td>
              <td>{day(b.check_in)}, {b.nights} n.</td>
              <td className="is-num">{money(b.stay_amount)}</td>
              <td className="is-num">{rateLabel(b.rate_type, b.rate_value)}</td>
              <td className="is-num"><strong>{money(b.commission)}</strong></td>
              {!pick && <td>{b.commission_paid_at ? day(b.commission_paid_at.slice(0, 10)) : "À payer"}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );

  return (
    <>
      <dl className="g-figures">
        <div><dt>À payer</dt><dd>{money(sum(due))}</dd></div>
        <div><dt>Déjà payé</dt><dd>{money(sum(paid))}</dd></div>
        <div><dt>Réservations</dt><dd>{lines.length}</dd></div>
        <div><dt>Taux habituel</dt><dd>{rateLabel(person.rate_type, person.rate_value)}</dd></div>
      </dl>

      {person.code && Boolean(person.active) && (
        <Card title={admin ? "Son lien" : "Votre lien"} note="Un visiteur qui réserve dans les 30 jours après avoir ouvert ce lien est compté automatiquement.">
          <p className="g-copy"><code>{link}</code> <CopyButton text={link} /></p>
          <details>
            <summary>Lien vers un appartement précis</summary>
            <ul className="g-plain">{apartments.filter((a) => a.status === "online").map((a) => <li key={a.id}>{a.name} <span className="g-copy"><code>{link}/{a.slug}</code> <CopyButton text={`${link}/${a.slug}`} /></span></li>)}</ul>
          </details>
        </Card>
      )}

      <Card title="À payer">
        {due.length === 0 ? <Empty>Aucune commission à payer.</Empty> : admin ? (
          <ActionForm action={pay.bind(null, person.id)} ask="Marquer les commissions cochées comme payées ?">
            {table(due, true)}
            <Save>Marquer comme payées</Save>
          </ActionForm>
        ) : table(due)}
      </Card>
      {paid.length > 0 && <Card title="Payées">{table(paid)}</Card>}

      {admin ? (
        <Card title="Taux" note="Un changement s’applique aux prochaines réservations. Celles déjà faites gardent leur taux. La commission se calcule sur le séjour, sans le ménage.">
          <ActionForm action={saveRate.bind(null, person.id)} className="g-form"><Rate type={person.rate_type} value={person.rate_value} /><Save /></ActionForm>
          <h3>Taux particuliers par appartement</h3>
          {rates.length > 0 && (
            <ul className="g-plain">
              {rates.map((r) => (
                <li key={r.apartment_id}>
                  <span>{r.name} : <strong>{rateLabel(r.rate_type, r.rate_value)}</strong></span>
                  <ActionForm action={deleteApartmentRate.bind(null, person.id, r.apartment_id)}><button className="g-link is-danger">Retirer</button></ActionForm>
                </li>
              ))}
            </ul>
          )}
          <ActionForm action={saveApartmentRate.bind(null, person.id)} className="g-form" reset>
            <Select label="Appartement" name="apartment" options={apartments.map((a) => [a.id, a.name])} />
            <Rate />
            <Save>Ajouter ce taux</Save>
          </ActionForm>
        </Card>
      ) : rates.length > 0 && (
        <Card title="Taux particuliers"><ul className="g-plain">{rates.map((r) => <li key={r.apartment_id}>{r.name} : <strong>{rateLabel(r.rate_type, r.rate_value)}</strong></li>)}</ul></Card>
      )}
    </>
  );
}
