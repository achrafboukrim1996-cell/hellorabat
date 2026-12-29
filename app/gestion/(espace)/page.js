import Link from "next/link";
import ButtonLink from "@/components/ButtonLink";
import CommissionSheet from "@/components/gestion/CommissionSheet";
import Icon from "@/components/gestion/Icon";
import TaskList from "@/components/gestion/TaskList";
import { Card, Head, Tag, monthName, shortDay } from "@/components/gestion/ui";
import { addDays, addMonths, today } from "@/lib/dates";
import { centimes, money, pickRate } from "@/lib/pricing";
import { waitingAffiliates } from "@/lib/server/affiliates";
import { listApartments, withAccess } from "@/lib/server/apartments";
import { requireUser } from "@/lib/server/auth";
import { backupState } from "@/lib/server/backup";
import { allRates, dueToAll, feeSql } from "@/lib/server/commissions";
import { all, get } from "@/lib/server/db";
import { mailReady } from "@/lib/server/mail";
import { getSettings } from "@/lib/server/settings";
import { listTasks, taskStaff } from "@/lib/server/tasks";

export const metadata = { title: "Accueil" };

async function reminders() {
  const [settings, apartments, waiting, rates, people, { last, downloaded }, booked, access] = await Promise.all([
    getSettings(), listApartments(), waitingAffiliates(), allRates(), all("SELECT id FROM users WHERE role IN ('commercial', 'courtier') AND active = 1"),
    backupState(), get("SELECT 1 AS ok FROM bookings LIMIT 1"), withAccess(),
  ]);
  const olderThan = (days, moment) => Date.now() - Date.parse(moment) > days * 86400000;
  const usual = rates.some((r) => !r.user_id && !r.apartment_id);
  const online = apartments.filter((a) => a.status === "online");
  // What the e-mails before the arrival and the departure still need. One line only, whatever the number of apartments.
  const silent = mailReady() ? online.filter((a) => !access.has(a.id) || !a.check_out) : [];
  const [next] = silent;
  const about = (a, tab) => `/gestion/appartements/${a.id}?onglet=${tab}`;
  return [
    waiting > 0 && [waiting === 1 ? "Une personne demande à devenir affiliée." : `${waiting} personnes demandent à devenir affiliées.`, "/gestion/affilies"],
    !usual && people.some((p) => !pickRate(rates, p.id).rate_value) && ["Réglez le taux de commission par défaut : pour l’instant, une personne sans taux personnel ne gagne rien.", "/gestion/commissions/taux"],
    !mailReady() && ["Les e-mails automatiques ne partent pas encore. En attendant, regardez les nouvelles réservations ici et envoyez la confirmation par WhatsApp.", "/gestion/reglages"],
    !settings.whatsapp && ["Ajoutez le numéro WhatsApp de l’agence pour afficher le bouton sur le site.", "/gestion/reglages"],
    !settings.email && ["Ajoutez l’e-mail de l’agence pour recevoir les réservations et les messages.", "/gestion/reglages"],
    ...online.map((a) => !a.photos.length && [`${a.name} n’apparaît pas sur le site : il n’a pas de photo.`, about(a, "photos")]),
    ...online.map((a) => !a.price && [`${a.name} n’a pas de prix : il ne peut pas être réservé en ligne.`, about(a, "prix")]),
    next && [silent.length > 1 ? `Pour les e-mails envoyés avant l’arrivée et le départ, ${silent.length} appartements sont à compléter. Commencez par ${next.name}.` : `${next.name} : écrivez ${[!access.has(next.id) && "comment entrer", !next.check_out && "l’heure de départ"].filter(Boolean).join(" et ")}, pour les e-mails envoyés avant l’arrivée et le départ.`, `${about(next, "infos")}#accueil`],
    ...online.map((a) => a.ical_error && [`${a.name} : le calendrier Airbnb ne répond pas.`, about(a, "dates")]),
    last && olderThan(3, last) && ["La sauvegarde automatique ne se fait plus. Prévenez la personne qui s’occupe du site.", "/gestion/reglages#sauvegardes"],
    booked && (!downloaded || olderThan(31, downloaded)) && [downloaded ? "Votre copie du site a plus d’un mois. Téléchargez-en une nouvelle." : "Téléchargez une première copie du site et gardez-la sur votre ordinateur.", "/gestion/reglages#sauvegardes"],
  ].filter(Boolean);
}

async function Admin({ user }) {
  const now = today();
  const month = now.slice(0, 7);
  const first = addMonths(`${month}-01`, -5);
  const [warnings, tasks, staff, months, unpaid, due, latest] = await Promise.all([
    reminders(),
    listTasks(user, now, now),
    taskStaff(),
    all(
      `SELECT substr(check_in, 1, 7) AS month, COUNT(*) AS bookings, SUM(nights) AS nights, SUM(total) AS total, SUM(CASE WHEN paid = 1 THEN total ELSE 0 END) AS paid, SUM(${feeSql}) AS commission
       FROM bookings b WHERE status = 'confirmed' AND check_in >= ? GROUP BY substr(check_in, 1, 7) ORDER BY month`, first),
    get("SELECT COUNT(*) AS n, COALESCE(SUM(total), 0) AS total FROM bookings WHERE status = 'confirmed' AND paid = 0"),
    dueToAll(),
    all("SELECT b.id, b.guest_name, b.check_in, b.check_out, b.total, b.status, b.source, a.name AS apartment FROM bookings b JOIN apartments a ON a.id = b.apartment_id ORDER BY b.id DESC LIMIT 5"),
  ]);
  const current = months.find((m) => m.month === month) ?? { bookings: 0, nights: 0, total: 0 };
  const best = Math.max(...months.map((m) => m.total), 1);

  return (
    <>
      <Head title={`Bonjour ${user.name.split(" ")[0]}`}>
        <Link className="g-link" href="/gestion/appartements">Changer un prix</Link>
        <ButtonLink className="btn g-btn" href="/gestion/reservations/nouvelle">Nouvelle réservation</ButtonLink>
      </Head>
      {warnings.length > 0 && <ul className="g-warnings">{warnings.map(([text, link]) => <li key={text}><Link href={link}><span>{text}</span><Icon name="next" /></Link></li>)}</ul>}
      <dl className="g-figures">
        <div><dt>Arrivées ce mois</dt><dd>{current.bookings}</dd></div>
        <div><dt>Revenus ce mois</dt><dd>{money(current.total)}</dd></div>
        <div><dt>Reste à encaisser</dt><dd>{money(unpaid.total)}</dd></div>
        <div><dt>Commissions à payer</dt><dd>{centimes(due)}</dd></div>
      </dl>
      <div className="g-cols">
        <Card title="À faire"><TaskList tasks={tasks} user={user} staff={staff} empty="Rien à faire aujourd’hui." /></Card>
        {latest.length > 0 && (
          <Card title="Dernières réservations">
            <ul className="g-latest">
              {latest.map((b) => (
                <li key={b.id}><Link href={`/gestion/reservations/${b.id}`}>
                  <span><strong>{b.guest_name}</strong>{b.status === "cancelled" ? <Tag tone="off">Annulée</Tag> : b.source === "site" && <Tag>Site</Tag>}</span>
                  <span>{b.apartment}, du {shortDay(b.check_in)} au {shortDay(b.check_out)}</span>
                  <strong>{money(b.total)}</strong>
                </Link></li>
              ))}
            </ul>
          </Card>
        )}
      </div>
      <Card title="Revenus" note="Par mois d’arrivée, réservations annulées non comprises.">
        {months.length ? (
          <div className="g-table is-stack">
            <table>
              <thead><tr><th>Mois</th><th className="is-num">Réservations</th><th className="is-num">Nuits</th><th className="is-num">Total</th><th className="is-num">Encaissé</th><th className="is-num">Commissions</th></tr></thead>
              <tbody>
                {months.map((m) => (
                  <tr key={m.month}>
                    <td className="is-main"><Link href={`/gestion/reservations?mois=${m.month}`}>{monthName(m.month)}</Link></td><td className="is-num" data-label="Réservations">{m.bookings}</td><td className="is-num" data-label="Nuits">{m.nights}</td>
                    <td className="is-num is-end"><strong>{money(m.total)}</strong><i className="g-part" style={{ "--part": m.total / best }} aria-hidden="true" /></td><td className="is-num" data-label="Encaissé">{money(m.paid)}</td><td className="is-num" data-label="Commissions">{centimes(m.commission)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : <p className="g-empty">Aucune réservation pour l’instant.</p>}
      </Card>
    </>
  );
}

export default async function Page() {
  const user = await requireUser();
  if (user.role === "admin") return <Admin user={user} />;
  if (user.role === "accueil") {
    const now = today();
    return (
      <>
        <Head title={`Bonjour ${user.name.split(" ")[0]}`} />
        <Card title="Aujourd’hui et demain"><TaskList tasks={await listTasks(user, now, addDays(now, 1))} user={user} /></Card>
      </>
    );
  }
  return (
    <>
      <Head title={`Bonjour ${user.name.split(" ")[0]}`}><ButtonLink className="btn g-btn" href="/gestion/reservations/nouvelle">Nouvelle réservation</ButtonLink></Head>
      <CommissionSheet personId={user.id} admin={false} />
    </>
  );
}
