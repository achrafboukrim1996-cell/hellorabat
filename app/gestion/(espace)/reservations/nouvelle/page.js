import { addBooking } from "@/app/gestion/actions";
import ActionForm from "@/components/gestion/ActionForm";
import Estimate from "@/components/gestion/Estimate";
import { Area, Card, Field, Head, Save, Select } from "@/components/gestion/ui";
import { today } from "@/lib/dates";
import { money } from "@/lib/pricing";
import { listApartments } from "@/lib/server/apartments";
import { requireUser } from "@/lib/server/auth";
import { all } from "@/lib/server/db";

export const metadata = { title: "Nouvelle réservation" };

export default async function Page({ searchParams }) {
  const user = await requireUser("bookings");
  const admin = user.role === "admin";
  const q = await searchParams;
  const [apartments, people] = await Promise.all([listApartments(), admin ? all("SELECT id, name FROM users WHERE active = 1 AND role IN ('commercial', 'courtier') ORDER BY name") : []]);

  const open = apartments.filter((a) => a.status !== "archived");

  return (
    <>
      <Head title="Nouvelle réservation" back={{ href: "/gestion/reservations", label: "Réservations" }} />
      <Card side title="Le séjour et le client" note={`Le prix se calcule tout seul et les nuits sont bloquées aussitôt.${admin ? "" : " La réservation est inscrite à votre nom."}`}>
        <ActionForm action={addBooking} className="g-form">
          <Select label="Appartement" name="apartment" defaultValue={q.appartement} options={open.map((a) => [a.id, `${a.name}, ${a.capacity} pers., ${a.price ? `${money(a.price)} la nuit` : "sans prix"}`])} />
          <Field label="Voyageurs" name="guests" type="number" min="1" max="30" defaultValue="2" required />
          <Field label="Arrivée" name="from" type="date" min={today()} defaultValue={q.arrivee} required />
          <Field label="Départ" name="to" type="date" min={today()} />
          <Estimate apartments={open.map(({ id, slug, price, price_weekend, price_month, cleaning, seasons }) => ({ id, slug, price, price_weekend, price_month, cleaning, seasons }))} />
          <Field label="Nom du client" name="name" required maxLength={120} />
          <Field label="Téléphone ou WhatsApp" name="phone" type="tel" maxLength={40} />
          {admin && <Select label="Apporteur" name="referrer" options={[["", "Personne"], ...people.map((p) => [p.id, p.name])]} hint="Sa commission se calcule toute seule." />}
          <details className="g-more is-wide">
            <summary>Plus d’options : {admin && "prix convenu, "}long séjour, virement, e-mail, langue, note</summary>
            <div className="g-form">
              {admin && <Field label="Prix convenu, ménage compris" unit="DH" name="price" inputMode="numeric" hint="Vide : le prix calculé." />}
              <Field label="Nombre de mois" name="months" type="number" min="0" max="12" hint="Pour un long séjour, au prix du mois. Laissez alors le départ vide." />
              <Field label="E-mail" name="email" type="email" maxLength={160} hint="Le client reçoit une confirmation." />
              <Select label="Langue du client" name="lang" options={[["fr", "Français"], ["en", "Anglais"], ["es", "Espagnol"], ["ar", "Arabe"]]} />
              <Select label="Règlement" name="payment" options={[["cash", "Espèces à l’arrivée"], ["transfer", "Virement"]]} />
              <Area label="Note" name="note" maxLength={1000} />
            </div>
          </details>
          <Save>Créer la réservation</Save>
        </ActionForm>
      </Card>
    </>
  );
}
