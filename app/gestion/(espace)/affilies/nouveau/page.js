import { createPerson } from "@/app/gestion/actions";
import ActionForm from "@/components/gestion/ActionForm";
import { Card, Field, Head, Rate, Save } from "@/components/gestion/ui";
import { requireUser } from "@/lib/server/auth";

export const metadata = { title: "Nouvel affilié" };

export default async function Page() {
  await requireUser("affiliates");
  return (
    <>
      <Head title="Nouvel affilié" back={{ href: "/gestion/affilies", label: "Affiliés" }} />
      <Card note="Il est validé tout de suite.">
        <ActionForm action={createPerson} className="g-form" reset>
          <input type="hidden" name="role" value="courtier" />
          <Field label="Nom" name="name" required maxLength={80} />
          <Field label="E-mail" name="email" type="email" maxLength={160} hint="Facultatif. Sans e-mail, il est suivi mais ne peut pas se connecter." />
          <Field label="Téléphone" name="phone" type="tel" maxLength={40} />
          <Field label="Ville" name="city" maxLength={60} />
          <Rate value={10} />
          <Field wide label="RIB" name="bank" inputMode="numeric" autoComplete="off" maxLength={60} hint="Facultatif. 24 chiffres." />
          <Save>Ajouter</Save>
        </ActionForm>
      </Card>
    </>
  );
}
