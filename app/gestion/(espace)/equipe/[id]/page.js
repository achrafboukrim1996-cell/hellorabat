import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { resetPassword, savePerson } from "@/app/gestion/actions";
import ActionForm from "@/components/gestion/ActionForm";
import { Card, Field, Head, Save, Select } from "@/components/gestion/ui";
import { requireUser, roles } from "@/lib/server/auth";
import { get } from "@/lib/server/db";

export const metadata = { title: "Fiche" };

export default async function Page({ params }) {
  await requireUser("team");
  const p = await get("SELECT id, name, email, phone, role, active FROM users WHERE id = ?", Number((await params).id) || 0);
  if (!p) notFound();
  if (p.role === "courtier") redirect(`/gestion/affilies/${p.id}`);
  return (
    <>
      <Head title={p.name} back={{ href: "/gestion/equipe", label: "Équipe" }}>
        {p.role === "commercial" && <Link className="g-link" href={`/gestion/commissions/${p.id}`}>Commissions et lien</Link>}
      </Head>
      <Card side title="Fiche">
        <ActionForm action={savePerson.bind(null, p.id)} className="g-form">
          <Field label="Nom" name="name" defaultValue={p.name} required maxLength={80} />
          <Select label="Rôle" name="role" defaultValue={p.role} options={Object.entries(roles)} />
          <Field label="E-mail" name="email" type="email" defaultValue={p.email ?? ""} maxLength={160} />
          <Field label="Téléphone" name="phone" type="tel" defaultValue={p.phone} maxLength={40} />
          <Select label="Accès" name="active" defaultValue={p.active} options={[[1, "Actif"], [0, "Coupé"]]} hint="Couper l’accès déconnecte la personne tout de suite." />
          <Save />
        </ActionForm>
      </Card>
      {p.email && (
        <Card side title="Mot de passe" note="L’ancien ne fonctionnera plus.">
          <ActionForm action={resetPassword.bind(null, p.id)} ask={`Créer un nouveau mot de passe pour ${p.name} ?`}><button className="g-link">Créer un nouveau mot de passe</button></ActionForm>
        </Card>
      )}
    </>
  );
}
