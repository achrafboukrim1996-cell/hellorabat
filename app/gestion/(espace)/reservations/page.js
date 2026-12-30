import Link from "next/link";
import ButtonLink from "@/components/ButtonLink";
import AutoForm from "@/components/gestion/AutoForm";
import { Empty, Head, Select, Tag, monthName, plainDay } from "@/components/gestion/ui";
import { money } from "@/lib/pricing";
import { requireUser } from "@/lib/server/auth";
import { listBookings } from "@/lib/server/bookings";
import { all } from "@/lib/server/db";

export const metadata = { title: "Réservations" };

export default async function Page({ searchParams }) {
  const user = await requireUser("bookings");
  const q = await searchParams;
  const [status, month, apartment] = [q.etat, q.mois, q.appartement].map((v) => (typeof v === "string" ? v : ""));
  const [rows, apartments, every] = await Promise.all([
    listBookings({ user, status, month, apartment: Number(apartment) || 0 }),
    all("SELECT id, name FROM apartments ORDER BY name"),
    listBookings({ user }),
  ]);
  // The months with an arrival, latest first, and the one asked for even when it is empty
  const months = [...new Set([...every.map((b) => b.check_in.slice(0, 7)), ...(/^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? [month] : [])])].sort().reverse();
  const kept = rows.filter((b) => b.status === "confirmed");
  const sum = (list) => list.reduce((n, b) => n + b.total, 0);

  return (
    <>
      <Head title="Réservations">
        <a className="g-link" href={`/gestion/export/reservations?${new URLSearchParams({ etat: status, mois: month, appartement: apartment })}`}>Exporter pour Excel</a>
        <ButtonLink className="btn g-btn" href="/gestion/reservations/nouvelle">Nouvelle réservation</ButtonLink>
      </Head>
      <AutoForm className="g-filters">
        <Select label="Mois d’arrivée" name="mois" defaultValue={month} options={[["", "Tous"], ...months.map((m) => [m, monthName(m)])]} />
        <Select label="Appartement" name="appartement" defaultValue={apartment} options={[["", "Tous"], ...apartments.map((a) => [a.id, a.name])]} />
        <Select label="État" name="etat" defaultValue={status} options={[["", "Toutes"], ["confirmed", "Confirmées"], ["cancelled", "Annulées"]]} />
        <noscript><button className="g-link">Filtrer</button></noscript>
      </AutoForm>
      <p className="g-note">{kept.length} confirmées, {money(sum(kept))} au total, {money(sum(kept.filter((b) => !b.paid)))} à encaisser.</p>
      {rows.length === 0 ? <Empty icon="bookings">Aucune réservation.</Empty> : (
        <div className="g-table is-stack">
          <table>
            <thead><tr><th>Client</th><th>Appartement</th><th>Arrivée</th><th>Départ</th><th className="is-num">Total</th><th>Règlement</th>{user.role === "admin" && <th>Apporteur</th>}<th>Référence</th></tr></thead>
            <tbody>
              {rows.map((b) => (
                <tr key={b.id} className={b.status === "cancelled" ? "is-off" : ""}>
                  <td className="is-main"><Link href={`/gestion/reservations/${b.id}`}>{b.guest_name}</Link></td>
                  <td>{b.apartment}</td>
                  {/* On a phone: "du 28 déc. au 3 janv. 2027" */}
                  <td data-label="du">{plainDay(b.check_in).slice(0, -5)}<span className="g-far"> {b.check_in.slice(0, 4)}</span></td>
                  <td data-label="au" className="is-until">{plainDay(b.check_out)}</td>
                  <td className="is-num is-end"><strong>{money(b.total)}</strong></td>
                  <td>{b.status === "cancelled" ? <Tag tone="off">Annulée</Tag> : b.paid ? <Tag tone="good">Réglée</Tag> : <Tag tone="warn">{b.payment === "cash" ? "À l’arrivée" : "Virement attendu"}</Tag>}</td>
                  {user.role === "admin" && <td data-label="Par">{b.referrer}</td>}
                  <td className="g-ref g-far">{b.ref}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
