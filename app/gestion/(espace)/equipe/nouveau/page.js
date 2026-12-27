import { createPerson } from "@/app/gestion/actions";
import ActionForm from "@/components/gestion/ActionForm";
import { Card, Field, Head, Rate, Save, Select } from "@/components/gestion/ui";
import { pickRate, rateText } from "@/lib/pricing";
import { requireUser, roles } from "@/lib/server/auth";
import { allRates } from "@/lib/server/commissions";

export const metadata = { title: "Nouvelle personne" };

export default async function Page() {
  await requireUser("team");
  const usual = pickRate(await allRates());
  return (
    <>
      <Head title="Nouvelle personne" back={{ href: "/gestion/equipe", label: "Équipe" }} />
      <Card side title="Sa fiche" note="Son mot de passe s’affiche une fois la personne ajoutée.">
        <ActionForm action={createPerson} className="g-form" reset>
          <Field label="Nom" name="name" required maxLength={80} />
          <Select label="Rôle" name="role" defaultValue="commercial" options={Object.entries(roles).filter(([role]) => role !== "courtier")} />
          <Field label="E-mail" name="email" type="email" maxLength={160} hint="Sert à se connecter." required />
          <Field label="Téléphone" name="phone" type="tel" maxLength={40} />
          <Rate optional hint={`Pour un commercial seulement. Vide : le taux par défaut, ${rateText(usual.rate_type, usual.rate_value)}.`} />
          <Save>Ajouter</Save>
        </ActionForm>
      </Card>
    </>
  );
}
