import { createPerson } from "@/app/gestion/actions";
import ActionForm from "@/components/gestion/ActionForm";
import { Card, Field, Head, Rate, Save, Select } from "@/components/gestion/ui";
import { requireUser, roles } from "@/lib/server/auth";

export const metadata = { title: "Nouvelle personne" };

export default async function Page() {
  await requireUser("team");
  return (
    <>
      <Head title="Nouvelle personne" back={{ href: "/gestion/equipe", label: "Équipe" }} />
      <Card>
        <ActionForm action={createPerson} className="g-form" reset>
          <Field label="Nom" name="name" required maxLength={80} />
          <Select label="Rôle" name="role" defaultValue="commercial" options={Object.entries(roles).filter(([role]) => role !== "courtier")} />
          <Field label="E-mail" name="email" type="email" maxLength={160} hint="Sert à se connecter." required />
          <Field label="Téléphone" name="phone" type="tel" maxLength={40} />
          <Rate value={10} />
          <p className="g-note is-wide">La commission ne concerne que les commerciaux.</p>
          <Save>Ajouter</Save>
        </ActionForm>
      </Card>
    </>
  );
}
