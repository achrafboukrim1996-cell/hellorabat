import { createApartment } from "@/app/gestion/actions";
import ActionForm from "@/components/gestion/ActionForm";
import { Card, Field, Head, Save } from "@/components/gestion/ui";
import { requireUser } from "@/lib/server/auth";

export const metadata = { title: "Nouvel appartement" };

export default async function Page() {
  await requireUser("apartments");
  return (
    <>
      <Head title="Nouvel appartement" back={{ href: "/gestion/appartements", label: "Appartements" }} />
      <Card side title="Étape 1 sur 3" note="Ensuite viennent les photos et le prix. Rien n’apparaît sur le site avant que vous appuyiez sur « Mettre en ligne ».">
        <ActionForm action={createApartment} className="g-form">
          <Field label="Nom" name="name" required maxLength={80} />
          <Field label="Ville" name="city" defaultValue="Rabat" required maxLength={60} />
          <Field label="Quartier" name="district" maxLength={60} />
          <Field label="Voyageurs au maximum" name="capacity" type="number" min="1" max="30" defaultValue="2" required />
          <Save>Continuer avec les photos</Save>
        </ActionForm>
      </Card>
    </>
  );
}
