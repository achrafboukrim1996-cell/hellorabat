import { notFound } from "next/navigation";
import { assignReferrer, cancel, markPaid } from "@/app/gestion/actions";
import ScrollTop from "@/components/ScrollTop";
import ActionForm from "@/components/gestion/ActionForm";
import { Card, Head, Save, Select, Tag, day, moment } from "@/components/gestion/ui";
import { money } from "@/lib/pricing";
import { href } from "@/lib/routes";
import { requireUser } from "@/lib/server/auth";
import { attributionLog, getBooking, rateLabel } from "@/lib/server/bookings";
import { all } from "@/lib/server/db";
import { guestText } from "@/lib/server/mail";
import { fullNumber, whatsappUrl } from "@/lib/server/settings";

export const metadata = { title: "Réservation" };

export default async function Page({ params }) {
  const user = await requireUser("bookings");
  const admin = user.role === "admin";
  const b = await getBooking((await params).id);
  if (!b || (!admin && b.referrer_id !== user.id)) notFound();
  const people = admin ? await all("SELECT id, name FROM users WHERE role IN ('commercial', 'courtier') AND (active = 1 OR id = ?) ORDER BY name", b.referrer_id ?? 0) : [];
  const changes = admin ? await attributionLog(b.id) : [];
  const open = b.status === "confirmed";
  const mobile = fullNumber(b.guest_phone);
  const onWhatsapp = mobile.replace(/\D/g, "").length > 9;
  const rows = [
    ["Appartement", b.apartment],
    ["Arrivée", [day(b.check_in), b.arrival_time].filter(Boolean).join(", ")],
    ["Départ", [day(b.check_out), b.departure_time].filter(Boolean).join(", ")],
    ["Nuits", b.nights],
    ["Voyageurs", b.guests],
    ["Séjour", money(b.stay_amount)],
    ["Ménage", money(b.cleaning)],
    ["Total", <strong key="t">{money(b.total)}</strong>],
    ["Règlement", b.payment === "cash" ? "Espèces à l’arrivée" : "Virement bancaire"],
    ["Origine", b.source === "site" ? "Site" : "Agence"],
    ["Créée", `${moment(b.created_at)}${b.maker ? `, par ${b.maker}` : ""}`],
  ];

  return (
    <>
      <ScrollTop />
      <Head title={b.ref} back={{ href: "/gestion/reservations", label: "Réservations" }}>
        {!open ? <Tag tone="off">Annulée</Tag> : b.paid ? <Tag tone="good">Réglée</Tag> : <Tag tone="warn">À régler</Tag>}
        <a className="g-link" href={href(b.lang, `/reservation/${b.ref}?cle=${b.access_key}`)} target="_blank">Page du client</a>
      </Head>
      <Card title={b.guest_name}>
        <p className="g-row">
          {b.guest_phone && <a className="g-link" href={`tel:${mobile}`}>{b.guest_phone}</a>}
          {onWhatsapp && <a className="g-link" href={whatsappUrl(mobile)} target="_blank" rel="noopener noreferrer">WhatsApp</a>}
          {b.guest_email && <a className="g-link" href={`mailto:${b.guest_email}`}>{b.guest_email}</a>}
        </p>
        {open && onWhatsapp && <p className="g-send"><a className="btn g-btn" href={whatsappUrl(mobile, await guestText(b))} target="_blank" rel="noopener noreferrer">Envoyer la confirmation sur WhatsApp</a></p>}
        {b.note && <p className="g-quote">{b.note}</p>}
        <dl className="g-list">{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        {admin && open && (
          <div className="g-row">
            <ActionForm action={markPaid.bind(null, b.id, !b.paid)}><button className={b.paid ? "g-link" : "btn g-btn"}>{b.paid ? "Marquer comme non réglée" : "Marquer comme réglée"}</button></ActionForm>
            <ActionForm action={cancel.bind(null, b.id)} ask={`Annuler la réservation de ${b.guest_name} ? Les nuits seront de nouveau libres. Le client n’est pas prévenu automatiquement.`}><button className="g-link is-danger">Annuler la réservation</button></ActionForm>
          </div>
        )}
      </Card>
      <Card title="Commission" note={b.commission_paid_at ? `Payée le ${day(b.commission_paid_at.slice(0, 10))}.` : ""}>
        <p>{b.referrer ? <>{b.referrer} : <strong>{money(open || b.commission_paid_at ? b.commission : 0)}</strong> ({rateLabel(b.rate_type, b.rate_value)})</> : "Aucun apporteur."}</p>
        {admin && open && !b.commission_paid_at && (
          <ActionForm action={assignReferrer.bind(null, b.id)} className="g-form">
            <Select key={b.referrer_id} label="Apporteur" name="referrer" defaultValue={b.referrer_id ?? ""} options={[["", "Personne"], ...people.map((p) => [p.id, p.name])]} hint="La commission est recalculée avec son taux actuel." />
            <Save />
          </ActionForm>
        )}
        {changes.length > 0 && (
          <>
            <h3>Historique de l’attribution</h3>
            <ul className="g-plain">{changes.map((c, i) => <li key={i}><span>{c.old_value ? `${c.old_value} → ${c.new_value || "Personne"}` : `Comptée pour ${c.new_value}`}</span><span className="g-soft">{moment(c.at)}, {c.author}</span></li>)}</ul>
          </>
        )}
      </Card>
    </>
  );
}
