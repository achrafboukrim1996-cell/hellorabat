import { changePassword } from "@/app/gestion/actions";
import ActionForm from "@/components/gestion/ActionForm";
import { Card, Field, Head, Save } from "@/components/gestion/ui";
import { requireUser } from "@/lib/server/auth";

export const metadata = { title: "Mon compte" };

export default async function Page() {
  await requireUser();
  return (
    <>
      <Head title="Mon compte" />
      <Card side title="Changer de mot de passe">
        <ActionForm action={changePassword} className="g-form" reset>
          <Field label="Mot de passe actuel" name="current" type="password" autoComplete="current-password" required />
          <Field label="Nouveau mot de passe" name="next" type="password" autoComplete="new-password" minLength={10} hint="Au moins 10 caractères." required />
          <Save />
        </ActionForm>
      </Card>
    </>
  );
}
