import { saveAgency, saveReferralDays } from "@/app/gestion/actions";
import ActionForm from "@/components/gestion/ActionForm";
import { Area, Card, Field, Head, Save } from "@/components/gestion/ui";
import { requireUser } from "@/lib/server/auth";
import { mailReady } from "@/lib/server/mail";
import { referralDays } from "@/lib/server/referral";
import { getSettings } from "@/lib/server/settings";

export const metadata = { title: "Réglages" };

export default async function Page() {
  await requireUser("settings");
  const s = await getSettings();
  return (
    <>
      <Head title="Réglages" />
      <Card side title="Coordonnées de l’agence" note="Ce qui est vide n’apparaît pas sur le site.">
        <ActionForm action={saveAgency} className="g-form">
          <Field label="WhatsApp" name="whatsapp" type="tel" defaultValue={s.whatsapp} placeholder="06 00 00 00 00" />
          <Field label="Téléphone affiché" name="phone" type="tel" defaultValue={s.phone} />
          <Field label="E-mail" name="email" type="email" defaultValue={s.email} hint="Affiché sur la page Contact, il reçoit aussi les réservations et les messages." wide />
          <Area label="Coordonnées bancaires" name="bank" defaultValue={s.bank} maxLength={600} hint="Montrées seulement aux clients qui ont réservé et choisi le virement." />
          <Save />
        </ActionForm>
      </Card>
      <Card side title="Liens des affiliés" note="Si un visiteur réserve dans ce délai après avoir ouvert un lien, la réservation est comptée à cette personne. Un changement vaut pour les liens ouverts à partir de maintenant.">
        <ActionForm action={saveReferralDays} className="g-form">
          <Field label="Durée, en jours" name="referral_days" type="number" min="1" max="365" defaultValue={await referralDays()} required />
          <Save />
        </ActionForm>
      </Card>
      <Card side title="E-mails"><p>{mailReady() ? "Les e-mails partent automatiquement : la confirmation au client, les réservations et les messages à l’agence, et aux affiliés l’ouverture de leur compte, leurs réservations et leurs paiements." : "L’envoi automatique n’est pas encore branché. La personne qui gère le site le fait une seule fois (SMTP_URL et MAIL_FROM dans .env.local)."}</p></Card>
    </>
  );
}
