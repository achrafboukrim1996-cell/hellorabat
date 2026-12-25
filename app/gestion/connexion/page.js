import { redirect } from "next/navigation";
import { login } from "@/app/gestion/actions";
import Logo from "@/components/Logo";
import ActionForm from "@/components/gestion/ActionForm";
import { Field, Save } from "@/components/gestion/ui";
import { currentUser } from "@/lib/server/auth";

export const metadata = { title: "Connexion" };

export default async function Page() {
  if (await currentUser()) redirect("/gestion");
  return (
    <main className="g-login">
      <a href="/" aria-label="HelloRabat, retour au site"><Logo /></a>
      <h1>Espace équipe</h1>
      <ActionForm action={login} className="g-form">
        <Field label="E-mail" name="email" type="email" autoComplete="username" required wide />
        <Field label="Mot de passe" name="password" type="password" autoComplete="current-password" required wide />
        <Save>Se connecter</Save>
      </ActionForm>
      <p className="g-note">Mot de passe oublié ? L’administrateur peut vous en donner un nouveau.</p>
    </main>
  );
}
