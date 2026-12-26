import Link from "next/link";
import ButtonLink from "@/components/ButtonLink";
import AutoForm from "@/components/gestion/AutoForm";
import { Empty, Field, Head, Select, Tag } from "@/components/gestion/ui";
import { formatDate } from "@/lib/dates";
import { money } from "@/lib/pricing";
import { requireUser } from "@/lib/server/auth";
import { listBookings } from "@/lib/server/bookings";
import { all } from "@/lib/server/db";

export const metadata = { title: "Réservations" };

const day = (date) => formatDate(date, "fr-FR", { day: "numeric", month: "short", year: "numeric" });

export default async function Page({ searchParams }) {
  const user = await requireUser("bookings");
  const q = await searchParams;
  const [status, month, apartment] = [q.etat, q.mois, q.appartement].map((v) => (typeof v === "string" ? v : ""));
  const [rows, apartments] = await Promise.all([
    listBookings({ user, status, month, apartment: Number(apartment) || 0 }),
    all("SELECT id, name FROM apartments ORDER BY name"),
  ]);
  const kept = rows.filter((b) => b.status === "confirmed");
  const sum = (list) => list.reduce((n, b) => n + b.total, 0);

  return (
    <>
      <Head title="Réservations">
        <a className="g-link" href={`/gestion/export/reservations?${new URLSearchParams({ etat: status, mois: month, appartement: apartment })}`}>Exporter pour Excel</a>
        <ButtonLink className="btn g-btn" href="/gestion/reservations/nouvelle">Nouvelle réservation</ButtonLink>
      </Head>
      <AutoForm className="g-filters">
        <Field label="Mois d’arrivée" name="mois" type="month" defaultValue={month} />
        <Select label="Appartement" name="appartement" defaultValue={apartment} options={[["", "Tous"], ...apartments.map((a) => [a.id, a.name])]} />
        <Select label="État" name="etat" defaultValue={status} options={[["", "Toutes"], ["confirmed", "Confirmées"], ["cancelled", "Annulées"]]} />
        <noscript><button className="g-link">Filtrer</button></noscript>
      </AutoForm>
      <p className="g-note">{kept.length} confirmées, {money(sum(kept))} au total, {money(sum(kept.filter((b) => !b.paid)))} à encaisser.</p>
      {rows.length === 0 ? <Empty>Aucune réservation.</Empty> : (
        <div className="g-table">
          <table>
            <thead><tr><th>Réservation</th><th>Client</th><th>Appartement</th><th>Arrivée</th><th>Départ</th><th className="is-num">Total</th><th>Règlement</th>{user.role === "admin" && <th>Apporteur</th>}</tr></thead>
            <tbody>
              {rows.map((b) => (
                <tr key={b.id} className={b.status === "cancelled" ? "is-off" : ""}>
                  <td><Link href={`/gestion/reservations/${b.id}`}>{b.ref}</Link></td>
                  <td>{b.guest_name}</td>
                  <td>{b.apartment}</td>
                  <td>{day(b.check_in)}</td>
                  <td>{day(b.check_out)}</td>
                  <td className="is-num"><strong>{money(b.total)}</strong></td>
                  <td>{b.status === "cancelled" ? <Tag tone="off">Annulée</Tag> : b.paid ? <Tag tone="good">Réglée</Tag> : <Tag tone="warn">{b.payment === "cash" ? "Espèces à l’arrivée" : "Virement attendu"}</Tag>}</td>
                  {user.role === "admin" && <td>{b.referrer}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
