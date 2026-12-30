import Link from "next/link";
import { saveAgency, saveBank, saveLegal, saveMails, saveReferralDays } from "@/app/gestion/actions";
import ActionForm from "@/components/gestion/ActionForm";
import { Area, Card, Field, Head, Save, moment } from "@/components/gestion/ui";
import { requireUser } from "@/lib/server/auth";
import { backupState, KEPT } from "@/lib/server/backup";
import { mailReady } from "@/lib/server/mail";
import { referralDays } from "@/lib/server/referral";
import { getSettings } from "@/lib/server/settings";

export const metadata = { title: "Réglages" };

export default async function Page() {
  await requireUser("settings");
  const [s, { last, downloaded }] = await Promise.all([getSettings(), backupState()]);
  return (
    <>
      <Head title="Réglages" sub="Chaque changement s’enregistre tout seul, sauf le RIB." />
      <Card side title="Coordonnées de l’agence" note="Ce qui est vide n’apparaît pas sur le site.">
        <ActionForm action={saveAgency} className="g-form" live>
          <Field label="WhatsApp" name="whatsapp" type="tel" defaultValue={s.whatsapp} placeholder="06 00 00 00 00" />
          <Field label="Téléphone affiché" name="phone" type="tel" defaultValue={s.phone} />
          <Field label="E-mail" name="email" type="email" defaultValue={s.email} hint="Affiché sur la page « Contactez-nous », il reçoit aussi les réservations et les messages." wide />
        </ActionForm>
      </Card>
      <Card side title="Coordonnées bancaires" note="Montrées seulement aux clients qui ont réservé et choisi le virement.">
        <ActionForm action={saveBank} className="g-form">
          <Area label="RIB et nom du titulaire" name="bank" defaultValue={s.bank} maxLength={600} />
          <Save />
        </ActionForm>
      </Card>
      <Card side id="sauvegardes" title="Sauvegardes" note={`Le site se copie tout seul chaque jour et garde les ${KEPT} dernières copies.`}>
        <p>Gardez aussi une copie en dehors du site, sur votre ordinateur ou une clé USB : une fois par mois suffit. Elle contient tout, avec les coordonnées de vos clients. Ne la donnez à personne.</p>
        <p className="g-soft">{last ? `Dernière copie automatique : ${moment(last)}.` : "La première copie automatique se fait dans les minutes qui viennent."} {downloaded ? `Dernier téléchargement : ${moment(downloaded)}.` : "Jamais téléchargée."}</p>
        <a className="btn g-btn" href="/gestion/export/sauvegarde" download>Télécharger une sauvegarde</a>
      </Card>
      <Card side title="Page de confidentialité" note={<>Elle explique aux visiteurs ce que le site garde sur eux. <Link className="g-link" href="/confidentialite">Lire la page</Link></>}>
        <ActionForm action={saveLegal} className="g-form" live>
          <Field label="Nom officiel" name="legal_name" defaultValue={s.legal_name} maxLength={160} hint="Celui de la société, ou le vôtre." />
          <Field label="Déclaration à la CNDP" name="legal_notice" defaultValue={s.legal_notice} maxLength={80} hint="Le numéro du récépissé, si vous en avez un." />
          <Field label="Adresse" name="legal_address" defaultValue={s.legal_address} maxLength={240} hint="Ce qui est vide n’apparaît pas." wide />
        </ActionForm>
      </Card>
      <Card side title="Liens des affiliés" note="Si un visiteur réserve dans ce délai après avoir ouvert un lien, la réservation est comptée à cette personne. Un changement vaut pour les liens ouverts à partir de maintenant.">
        <ActionForm action={saveReferralDays} className="g-form" live>
          <Field label="Durée" unit="jours" name="referral_days" type="number" min="1" max="365" defaultValue={await referralDays()} required />
        </ActionForm>
      </Card>
      <Card side id="emails" title="E-mails automatiques" note={mailReady() ? <>Ils partent tout seuls. <Link className="g-link" href="/gestion/aide">Voir lesquels</Link></> : "L’envoi n’est pas encore branché. La personne qui gère le site le fait une seule fois (SMTP_URL et MAIL_FROM dans .env.local)."}>
        <ActionForm action={saveMails} className="g-form" live>
          <Field label="Lien pour laisser un avis Google" name="google_review" type="url" defaultValue={s.google_review} maxLength={400} placeholder="https://g.page/r/…/review" hint="Dans votre fiche Google, « Demander des avis ». Vide : aucun avis n’est demandé aux clients." wide />
          <Area label="Conditions d’annulation" name="policy_fr" defaultValue={s.policy_fr} maxLength={1500} hint="Écrites dans la confirmation. Vide : l’e-mail n’en parle pas." />
          <Area label="Conditions d’annulation, en anglais" name="policy_en" lang="en" defaultValue={s.policy_en} maxLength={1500} />
        </ActionForm>
      </Card>
    </>
  );
}
