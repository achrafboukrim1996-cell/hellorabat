import Link from "next/link";
import { notFound } from "next/navigation";
import { resetPassword, savePerson } from "@/app/gestion/actions";
import ActionForm from "@/components/gestion/ActionForm";
import AffiliateButtons from "@/components/gestion/AffiliateButtons";
import CopyButton from "@/components/gestion/CopyButton";
import { Card, Field, Head, Save, Select, Tag, moment } from "@/components/gestion/ui";
import { pickRate, rateText } from "@/lib/pricing";
import { getAffiliate, showBank, statuses, statusLog } from "@/lib/server/affiliates";
import { requireUser, roles } from "@/lib/server/auth";
import { allRates } from "@/lib/server/commissions";
import { canWriteTo } from "@/lib/server/mail";
import { clicksOf, linkOf, publicAddress } from "@/lib/server/referral";

export const metadata = { title: "Affilié" };

const explain = {
  pending: "Son espace reste fermé jusqu’à votre réponse.",
  active: "Son lien fonctionne et son espace est ouvert.",
  refused: "Son espace est fermé. Vous pouvez encore changer d’avis.",
  suspended: "Son espace est fermé et son lien ne compte plus de nouvelles réservations. Ses anciennes commissions restent dues.",
};

export default async function Page({ params }) {
  await requireUser("affiliates");
  const p = await getAffiliate((await params).id);
  if (!p) notFound();
  const [changes, address, clicks, rates, told] = await Promise.all([statusLog(p.id), publicAddress(), clicksOf(p.id), allRates(), canWriteTo(p.id)]);
  const rate = pickRate(rates, p.id);
  const link = linkOf(address, p.code);
  return (
    <>
      <Head title={p.name} back={{ href: "/gestion/affilies", label: "Affiliés" }}>
        {p.code && <Link className="g-link" href={`/gestion/commissions/${p.id}`}>Taux et commissions</Link>}
      </Head>
      <Card side title={<>{statuses[p.status]}{p.email && !p.email_verified_at && <Tag>E-mail pas encore confirmé</Tag>}</>} note={`${explain[p.status]}${told && p.status !== "active" ? " Dès que le compte est actif, un e-mail lui donne son lien." : ""}`}>
        <AffiliateButtons person={p} />
      </Card>
      {p.status === "active" && (
        <Card side title="Son lien" note={`Code ${p.code}, taux ${rateText(rate.rate_type, rate.rate_value)}, lien ouvert ${clicks} fois.${rate.rate_value ? "" : " Ouvrez « Taux et commissions » pour régler son taux."}`}>
          <p className="g-copy"><code>{link}</code> <CopyButton text={link} /></p>
        </Card>
      )}
      <Card side title="Fiche">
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
            {changes.map((c, i) => <li key={i}><span>{c.old_value ? `${statuses[c.old_value]} → ${statuses[c.new_value]}` : c.new_value === "pending" ? "Demande envoyée" : `Ajouté, ${statuses[c.new_value].toLowerCase()}`}</span><span className="g-soft">{moment(c.at)}, {c.author}</span></li>)}
          </ul>
        </Card>
      )}
    </>
  );
}
