import Link from "next/link";
import { Card, Head } from "@/components/gestion/ui";
import { requireUser } from "@/lib/server/auth";

export const metadata = { title: "Aide" };

const go = (href, label) => <Link className="g-link" href={href}>{label}</Link>;

// [who can do it, question, steps]
const topics = [
  ["a", "Changer un prix", <>Ouvrez {go("/gestion/appartements", "Appartements")}, écrivez le nouveau prix sous le nom, puis OK. Le site change aussitôt.</>],
  ["a", "Mettre un autre prix le week-end, l’été ou pendant les fêtes", <>Dans {go("/gestion/appartements", "Appartements")}, choisissez « Week-end et saisons ».</>],
  ["a", "Ajouter un appartement", <>{go("/gestion/appartements/nouveau", "Ajouter un appartement")} : son nom, ses photos, son prix, puis « Mettre en ligne ».</>],
  ["a", "Changer les photos", "Dans Appartements, choisissez « Photos ». Vous pouvez en ajouter plusieurs à la fois, même depuis un iPhone. « Mettre en couverture » choisit la première."],
  ["a", "Cacher un appartement un moment", "Ouvrez l’appartement, puis « Retirer du site ». Rien n’est perdu, « Mettre en ligne » le fait revenir."],
  ["ac", "Noter une réservation prise par téléphone", <>{go("/gestion/reservations/nouvelle", "Nouvelle réservation")}, ou touchez un jour libre dans le {go("/gestion/planning", "Planning")}. Le prix s’affiche avant d’enregistrer.</>],
  ["ac", "Envoyer la confirmation au client", "Ouvrez la réservation, puis « Envoyer la confirmation sur WhatsApp ». Le message est déjà écrit, dans la langue du client."],
  ["a", "Bloquer des dates", "Dans Appartements, choisissez « Dates »."],
  ["a", "Éviter les doubles réservations avec Airbnb", "Dans Appartements, « Dates » : collez le lien du calendrier Airbnb, et donnez à Airbnb le lien du site. À faire une fois par appartement."],
  ["a", "Ajouter un courtier", <>{go("/gestion/equipe/nouveau?role=courtier", "Ajouter un courtier")} avec son nom et son taux. Envoyez-lui son lien, affiché dans {go("/gestion/commissions", "Commissions")}.</>],
  ["a", "Payer un courtier", <>Dans {go("/gestion/commissions", "Commissions")}, ouvrez son nom, cochez les réservations payées, puis « Marquer comme payées ».</>],
  ["ck", "Gagner une commission", "Envoyez votre lien, affiché sur la page d’accueil. Une réservation faite dans les 30 jours qui suivent la visite vous est comptée automatiquement."],
  ["al", "Suivre les arrivées et le ménage", <>Tout est dans {go("/gestion/taches", "Tâches")}. Touchez « C’est fait » quand c’est terminé, et « Marquer comme réglé » quand le client a payé.</>],
  ["a", "Donner un nouveau mot de passe", <>Dans {go("/gestion/equipe", "Équipe")}, ouvrez la personne, puis créez un nouveau mot de passe.</>],
];
const letters = { admin: "a", commercial: "c", courtier: "k", accueil: "l" };

export default async function Page() {
  const user = await requireUser();
  return (
    <>
      <Head title="Aide" />
      <Card>
        <div className="g-help">
          {topics.filter(([who]) => who.includes(letters[user.role])).map(([, title, text]) => <details key={title}><summary>{title}</summary><p>{text}</p></details>)}
        </div>
      </Card>
    </>
  );
}
