import Link from "next/link";
import { notFound } from "next/navigation";
import { deleteAffiliate, removeRate, resetPassword, savePerson, saveRate } from "@/app/gestion/actions";
import CopyField from "@/components/Copy";
import ActionForm from "@/components/gestion/ActionForm";
import AffiliateButtons from "@/components/gestion/AffiliateButtons";
import { Card, Field, Head, Rate, Save, Select, moment } from "@/components/gestion/ui";
import { centimes, pickRate, rateText } from "@/lib/pricing";
import { getAffiliate, showBank, statuses, statusLog } from "@/lib/server/affiliates";
import { requireUser, roles } from "@/lib/server/auth";
import { allRates, broughtIn, commissionLines, sumOf } from "@/lib/server/commissions";
import { canWriteTo } from "@/lib/server/mail";
import { clicksOf, linkOf, publicAddress } from "@/lib/server/referral";

export const metadata = { title: "Affilié" };

const explain = {
  pending: "Son espace est fermé.",
  active: "Son lien fonctionne et son espace est ouvert. Pour supprimer ce compte, suspendez-le d’abord.",
  refused: "Son espace est fermé.",
  suspended: "Son espace est fermé et son lien ne compte plus de nouvelles réservations. Ses anciennes commissions restent acquises.",
};

export default async function Page({ params }) {
  await requireUser("affiliates");
  const p = await getAffiliate((await params).id);
  if (!p) notFound();
  const [changes, address, clicks, rates, told, lines] = await Promise.all([statusLog(p.id), publicAddress(), clicksOf(p.id), allRates(), canWriteTo(p.id), commissionLines(p.id)]);
  const [rate, usual, own] = [pickRate(rates, p.id), pickRate(rates), rates.find((r) => r.user_id === p.id && !r.apartment_id)];
  const label = (r) => rateText(r.rate_type, r.rate_value);
  const link = linkOf(address, p.code);
  const unpaid = sumOf(lines, "due") + sumOf(lines, "pending");
  return (
    <>
      <Head title={p.name} back={{ href: "/gestion/affilies", label: "Affiliés" }}>
        {p.code && <Link className="g-link" href={`/gestion/commissions/${p.id}`}>Toutes ses commissions</Link>}
      </Head>
      <dl className="g-figures">
        <div><dt>Total acquis</dt><dd>{centimes(sumOf(lines, "due") + sumOf(lines, "paid"))}</dd></div>
        <div><dt>En attente, séjour à venir</dt><dd>{centimes(sumOf(lines, "pending"))}</dd></div>
        <div><dt>Réservations</dt><dd>{broughtIn(lines, p.id).count}</dd></div>
        <div><dt>Taux</dt><dd>{label(rate)}</dd></div>
      </dl>
      <Card side title={statuses[p.status]} note={`${explain[p.status]}${told ? " Un changement lui est annoncé par e-mail." : ""}`}>
        <AffiliateButtons person={p} />
      </Card>
      {p.status === "active" && (
        <Card side title="Son lien" note={`Code ${p.code}, lien ouvert ${clicks} fois.`}>
          <p><CopyField text={link} /></p>
        </Card>
      )}
      <Card side title="Son taux" note="Un changement s’applique aux prochaines réservations. Celles déjà faites gardent leur taux.">
        <ActionForm action={saveRate.bind(null, p.id)} className="g-form"><Rate key={own?.updated_at} rate={own ?? usual} hint={own ? undefined : `C’est le taux par défaut. En écrire un autre ne change que ${p.name}.`} /><Save /></ActionForm>
        {own && <ActionForm action={removeRate.bind(null, p.id, null)}><button className="g-link is-danger">Revenir au taux par défaut ({label(usual)})</button></ActionForm>}
      </Card>
      <Card side title="Fiche" note={p.terms_at && `Conditions acceptées le ${moment(p.terms_at)}.`}>
        <ActionForm action={savePerson.bind(null, p.id)} className="g-form">
          <Field label="Nom" name="name" defaultValue={p.name} required maxLength={80} />
          <Select label="Rôle" name="role" defaultValue="courtier" options={Object.entries(roles)} hint="Un autre rôle place cette personne dans l’équipe." />
          <Field label="E-mail" name="email" type="email" defaultValue={p.email ?? ""} maxLength={160} />
          <Field label="Téléphone" name="phone" type="tel" defaultValue={p.phone} maxLength={40} />
          <Field label="Ville" name="city" defaultValue={p.city} maxLength={60} />
          <Field label="RIB" name="bank" defaultValue={showBank(p.bank)} inputMode="numeric" autoComplete="off" maxLength={60} hint="Visible par cette personne et par vous seulement." />
          <Save />
        </ActionForm>
      </Card>
      {p.email && (
        <Card side title="Mot de passe" note="L’ancien ne fonctionnera plus.">
          <ActionForm action={resetPassword.bind(null, p.id)} ask={`Créer un nouveau mot de passe pour ${p.name} ?`}><button className="g-link">Créer un nouveau mot de passe</button></ActionForm>
        </Card>
      )}
      {changes.length > 0 && (
        <Card side title="Changements de statut">
          <ul className="g-plain">
            {changes.map((c, i) => <li key={i}><span>{c.old_value ? `${statuses[c.old_value]} → ${statuses[c.new_value]}` : c.new_value === "pending" ? "Demande envoyée" : c.new_value === "active" ? "Compte ouvert" : `Ajouté, ${statuses[c.new_value].toLowerCase()}`}</span><span className="g-soft">{moment(c.at)}, {c.author}</span></li>)}
          </ul>
        </Card>
      )}
      {p.status !== "active" && (
        <Card side title="Supprimer" note="Son accès, son e-mail, son téléphone et son RIB sont effacés. Son nom reste sur ses réservations et ses commissions, pour vos comptes. Cette personne pourra s’inscrire de nouveau : pour l’en empêcher, laissez le compte suspendu.">
          <ActionForm action={deleteAffiliate.bind(null, p.id)} ask={`Supprimer ${p.name} ? C’est définitif.${unpaid > 0 ? ` Il reste ${centimes(unpaid)} de commissions sans paiement noté : si vous les lui devez encore, réglez-les d’abord.` : ""}`}><button className="g-link is-danger" title="Supprimer">Supprimer cet affilié</button></ActionForm>
        </Card>
      )}
    </>
  );
}
