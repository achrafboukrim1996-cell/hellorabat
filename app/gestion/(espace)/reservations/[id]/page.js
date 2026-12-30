import { notFound } from "next/navigation";
import { assignReferrer, cancel, changeStay, markPaid } from "@/app/gestion/actions";
import ScrollTop from "@/components/ScrollTop";
import ActionForm from "@/components/gestion/ActionForm";
import ChangeStay from "@/components/gestion/ChangeStay";
import Icon from "@/components/gestion/Icon";
import MailList from "@/components/gestion/MailList";
import { Card, Field, Head, Save, Select, Tag, day, moment } from "@/components/gestion/ui";
import { today } from "@/lib/dates";
import { centimes, money, rateText } from "@/lib/pricing";
import { href } from "@/lib/routes";
import { getApartment, takenByOthers, toRanges } from "@/lib/server/apartments";
import { requireUser } from "@/lib/server/auth";
import { attributionLog, getBooking } from "@/lib/server/bookings";
import { bookingLines, earned } from "@/lib/server/commissions";
import { all } from "@/lib/server/db";
import { canTellGuest, guestText } from "@/lib/server/mail";
import { fullNumber, whatsappUrl } from "@/lib/server/settings";
import { notes, states } from "@/lib/server/statement";

export const metadata = { title: "Réservation" };

export default async function Page({ params }) {
  const user = await requireUser("bookings");
  const admin = user.role === "admin";
  const b = await getBooking((await params).id);
  if (!b || (!admin && b.referrer_id !== user.id)) notFound();
  const people = admin ? await all("SELECT id, name FROM users WHERE role IN ('commercial', 'courtier') AND (active = 1 OR id = ?) ORDER BY name", b.referrer_id ?? 0) : [];
  const changes = admin ? await attributionLog(b.id) : [];
  const open = b.status === "confirmed";
  const told = canTellGuest(b);
  // A commercial only sees their own commission, even on a booking that was somebody else's before
  const lines = (await bookingLines(b.id)).filter((l) => admin || l.user_id === user.id);
  const [apartment, taken] = admin && open ? [await getApartment(b.apartment_id), toRanges(await takenByOthers(b, b.check_in < today() ? b.check_in : today(), "9999"))] : [];
  const mobile = fullNumber(b.guest_phone);
  const onWhatsapp = mobile.replace(/\D/g, "").length > 9;
  const rows = [
    ["Appartement", b.apartment],
    ["Arrivée", [day(b.check_in), b.arrival_time].filter(Boolean).join(", ")],
    ["Départ", [day(b.check_out), b.departure_time].filter(Boolean).join(", ")],
    ["Nuits", b.nights],
    ["Voyageurs", b.guests],
    ["Origine", b.source === "site" ? "Site" : "Agence"],
    ["Créée", `${moment(b.created_at)}${b.maker ? `, par ${b.maker}` : ""}`],
  ];

  return (
    <>
      <ScrollTop />
      <Head title={b.guest_name} sub={`Réservation ${b.ref}`} back={{ href: "/gestion/reservations", label: "Réservations" }}>
        {!open ? <Tag tone="off">Annulée</Tag> : b.paid ? <Tag tone="good">Réglée</Tag> : <Tag tone="warn">À régler</Tag>}
        <a className="g-link" href={href(b.lang, `/reservation/${b.ref}?cle=${b.access_key}`)} target="_blank">Page du client</a>
      </Head>
      <div className="g-cols">
        <Card title="Séjour">
          <p className="g-chips">
            {b.guest_phone && <a className="g-chip" href={`tel:${mobile}`}><Icon name="phone" />{b.guest_phone}</a>}
            {onWhatsapp && <a className="g-chip" href={whatsappUrl(mobile)} target="_blank" rel="noopener noreferrer"><Icon name="whatsapp" />WhatsApp</a>}
            {b.guest_email && <a className="g-chip" href={`mailto:${b.guest_email}`}><Icon name="mail" />{b.guest_email}</a>}
          </p>
          {b.note && <p className="g-quote">{b.note}</p>}
          <dl className="g-list">{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
          {open && onWhatsapp && <p><a className="btn g-btn" href={whatsappUrl(mobile, await guestText(b))} target="_blank" rel="noopener noreferrer">Envoyer la confirmation sur WhatsApp</a></p>}
        </Card>
        <Card title="Règlement">
          <dl className="g-list is-sum">
            <div><dt>Séjour</dt><dd>{money(b.stay_amount)}</dd></div>
            <div><dt>Ménage</dt><dd>{money(b.cleaning)}</dd></div>
            <div><dt>Mode</dt><dd>{b.payment === "cash" ? "Espèces à l’arrivée" : "Virement bancaire"}</dd></div>
            <div><dt>Total</dt><dd>{money(b.total)}</dd></div>
          </dl>
          {admin && open && (
            <div className="g-row">
              <ActionForm action={markPaid.bind(null, b.id, !b.paid)}><button className={b.paid ? "g-link" : "btn g-btn"}>{b.paid ? "Marquer comme non réglée" : "Marquer comme réglée"}</button></ActionForm>
            </div>
          )}
          {admin && open && (
            <details className="g-more">
              <summary>Annuler la réservation</summary>
              <ActionForm action={cancel.bind(null, b.id)} ask={`Annuler la réservation de ${b.guest_name} ? Les nuits seront de nouveau libres. ${told ? "Un e-mail part au client." : "Le client ne reçoit pas d’e-mail, prévenez-le."}`} className="g-form">
                <Select label="Qui annule ?" name="by" options={[["client", "Le client"], ["agence", "HelloRabat"]]} />
                {b.paid === 1 && <Field label="Montant à rembourser" unit="DH" name="refund" inputMode="numeric" hint="Écrit dans l’e-mail. Le remboursement se fait à la main." />}
                {told && <Field label="Raison" name="reason" maxLength={500} hint="Si HelloRabat annule, elle est écrite dans l’e-mail." wide />}
                <Save>Confirmer l’annulation</Save>
              </ActionForm>
            </details>
          )}
        </Card>
      </div>
      {admin && open && (
        <Card side title="Changer les dates ou le prix" note={`${told ? "Le client reçoit un e-mail avec les nouvelles dates et le nouveau prix." : "Le client ne reçoit pas d’e-mail, prévenez-le."} La commission suit, avec le taux du jour de la réservation.`}>
          <ActionForm action={changeStay.bind(null, b.id)} className="g-form">
            <ChangeStay key={`${b.check_in} ${b.check_out} ${b.total}`} booking={{ check_in: b.check_in, check_out: b.check_out, cleaning: b.cleaning, total: b.total }} apartment={(({ price, price_weekend, price_month, cleaning, seasons }) => ({ price, price_weekend, price_month, cleaning, seasons }))(apartment)} taken={taken} />
            <Save>Changer la réservation</Save>
          </ActionForm>
        </Card>
      )}
      <Card side title="Commission">
        {lines.length === 0 ? <p>Aucun apporteur.</p> : (
          <ul className="g-plain">
            {lines.map((l) => (
              <li key={l.id}>
                <span>{l.person} : <strong>{centimes(earned(l))}</strong>{l.kind === "booking" && l.state !== "cancelled" && ` (${l.rate_type === "fixed" ? "montant fixe" : `${rateText(l.rate_type, l.rate_value)} sur ${centimes(l.base)}`})`}{l.kind === "adjustment" && <small className="g-why">{notes[l.note]}</small>}</span>
                <span className="g-soft">{l.state === "paid" ? `${l.amount < 0 ? "Déduite" : "Payée"}, ${day(l.paid_on)}` : l.state === "pending" ? "Acquise à la fin du séjour" : l.note === "moved" && l.kind === "booking" ? "Annulée, comptée à quelqu’un d’autre" : l.amount < 0 ? "À déduire" : states[l.state]}</span>
              </li>
            ))}
          </ul>
        )}
        {admin && open && (
          <ActionForm action={assignReferrer.bind(null, b.id)} className="g-form">
            <Select key={b.referrer_id} label="Apporteur" name="referrer" defaultValue={b.referrer_id ?? ""} options={[["", "Personne"], ...people.map((p) => [p.id, p.name])]} hint={b.fee_paid_on ? "La commission est déjà payée : elle sera déduite des prochaines de cette personne." : "La commission est calculée avec le taux actuel de la nouvelle personne."} />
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
      {admin && <MailList bookingId={b.id} />}
    </>
  );
}
