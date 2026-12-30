import Link from "next/link";
import { Card, Head } from "@/components/gestion/ui";
import { requireUser } from "@/lib/server/auth";

export const metadata = { title: "Aide" };

const go = (href, label) => <Link className="g-link" href={href}>{label}</Link>;

// [who can do it, question, steps]
const topics = [
  ["a", "Changer un prix", <>Ouvrez {go("/gestion/appartements", "Appartements")}, écrivez le nouveau prix sous le nom, puis OK. Le site change aussitôt.</>],
  ["a", "Mettre un autre prix le week-end, l’été ou pendant les fêtes", <>Dans {go("/gestion/appartements", "Appartements")}, choisissez « Tous les prix ».</>],
  ["a", "Savoir dans quelle monnaie les visiteurs voient les prix", "En dirhams au Maroc, en euros en Europe, en dollars ailleurs. Chacun peut changer en haut du site, à côté de la langue. Vous écrivez toujours vos prix en dirhams : la conversion suit le cours du jour toute seule, et le prix exact en dirhams est affiché avant de réserver."],
  ["a", "Ajouter un appartement", <>{go("/gestion/appartements/nouveau", "Ajouter un appartement")} : son nom, ses photos, son prix, puis « Mettre en ligne ».</>],
  ["a", "Changer les photos", "Dans Appartements, choisissez « Photos ». Vous pouvez en ajouter plusieurs à la fois, même depuis un iPhone. « Mettre en couverture » choisit la première."],
  ["a", "Cacher un appartement un moment", "Ouvrez l’appartement, puis « Retirer du site ». Rien n’est perdu, « Mettre en ligne » le fait revenir."],
  ["ac", "Noter une réservation prise par téléphone", <>{go("/gestion/reservations/nouvelle", "Nouvelle réservation")}, ou touchez un jour libre dans le {go("/gestion/planning", "Planning")}. Le prix s’affiche avant d’enregistrer.</>],
  ["ac", "Envoyer la confirmation au client", "Ouvrez la réservation, puis « Envoyer la confirmation sur WhatsApp ». Le message est déjà écrit, dans la langue du client."],
  ["a", "Bloquer des dates", "Dans Appartements, choisissez « Dates »."],
  ["a", "Éviter les doubles réservations avec Airbnb", "Dans Appartements, « Dates » : collez le lien du calendrier Airbnb, et donnez à Airbnb le lien du site. À faire une fois par appartement."],
  ["a", "Comprendre l’affiliation", <>Elle marche toute seule. Une personne s’inscrit sur la page « Devenir affilié » : son compte est actif tout de suite, avec son lien et le taux par défaut. Chaque réservation faite par ce lien lui est comptée. Sa commission est acquise à la fin du séjour, annulée si la réservation l’est, recalculée si elle change. Tout est dans {go("/gestion/affilies", "Affiliés")}, et vous réglez chaque personne vous-même, en dehors du site.</>],
  ["a", "Savoir pourquoi un affilié n’a pas de commission sur une réservation", "Un affilié ne gagne rien sur ses propres séjours : même nom, même téléphone ou même e-mail que lui. L’Historique le note le jour de la réservation."],
  ["a", "Ajouter un affilié soi-même", <>{go("/gestion/affilies/nouveau", "Ajouter un affilié")} avec son nom et son taux. Son lien est sur sa fiche.</>],
  ["a", "Arrêter un affilié", <>Dans {go("/gestion/affilies", "Affiliés")}, ouvrez son nom, puis « Suspendre ». Son lien ne compte plus de nouvelles réservations. « Réactiver » le remet en route.</>],
  ["a", "Supprimer un affilié", <>Suspendez-le d’abord, puis choisissez « Supprimer cet affilié » en bas de sa fiche. Son accès et ses coordonnées sont effacés, ses réservations et ses commissions restent dans vos comptes. Il pourra s’inscrire de nouveau : pour l’en empêcher, laissez-le suspendu.</>],
  ["a", "Corriger la personne à qui une réservation est comptée", <>Dans {go("/gestion/reservations", "Réservations")}, ouvrez la réservation et changez l’apporteur. L’ancien nom reste noté dessous.</>],
  ["a", "Changer la durée des liens", <>Dans {go("/gestion/reglages", "Réglages")}, « Liens des affiliés ».</>],
  ["a", "Changer les taux de commission", <>Le taux par défaut est dans {go("/gestion/commissions/taux", "Taux de commission")}. Celui d’un affilié se change sur sa fiche, dans {go("/gestion/affilies", "Affiliés")}. Le nouveau taux s’applique aux réservations suivantes.</>],
  ["a", "Garder une trace d’un paiement", <>C’est facultatif. Dans {go("/gestion/commissions", "Commissions")}, ouvrez son nom, puis « Noter un paiement ». Laissez cochées les commissions réglées, indiquez la date et le mode, et la personne le voit dans son espace.</>],
  ["a", "Corriger un paiement déjà noté", <>Dans {go("/gestion/commissions", "Commissions")}, ouvrez son nom, puis « Corriger » sous le paiement. La date, le mode et la référence se changent, jamais le montant.</>],
  ["a", "Voir qui apporte le plus de réservations", <>Dans {go("/gestion/commissions/classement", "Classement")}, pour toutes les dates, une année ou un mois.</>],
  ["a", "Savoir qui a changé un taux ou noté un paiement", <>Tout est dans le {go("/gestion/commissions/journal", "Journal")}, avec la date, l’auteur et la valeur d’avant.</>],
  ["a", "Envoyer son relevé à un affilié ou à un commercial", <>Dans {go("/gestion/commissions", "Commissions")}, ouvrez son nom, puis « Relevé PDF ». Un affilié peut aussi le télécharger dans son espace.</>],
  ["c", "Télécharger son relevé de commissions", <>Dans {go("/gestion/commissions", "Commissions")}, choisissez « Relevé PDF ».</>],
  ["a", "Changer les dates ou le prix d’une réservation", <>Dans {go("/gestion/reservations", "Réservations")}, ouvrez la réservation. Le prix du site s’affiche pour les nouvelles dates, vous pouvez en écrire un autre. La commission suit toute seule, et le client reçoit un e-mail.</>],
  ["a", "Annuler une réservation", <>Dans {go("/gestion/reservations", "Réservations")}, ouvrez la réservation, puis « Annuler la réservation ». Choisissez qui annule : le client reçoit l’e-mail qui convient.</>],
  ["a", "Annuler une réservation dont la commission est déjà payée", "Annulez-la normalement. La somme est déduite toute seule de la prochaine commission de cette personne."],
  ["c", "Gagner une commission", "Envoyez votre lien, affiché sur la page d’accueil. Quand un visiteur l’ouvre puis réserve, la réservation vous est comptée automatiquement. La durée est écrite au-dessus du lien."],
  ["al", "Suivre les arrivées et le ménage", <>Tout est dans {go("/gestion/taches", "Tâches")}. Touchez « C’est fait » quand c’est terminé, et « Marquer comme réglé » quand le client a payé.</>],
  ["a", "Savoir quels e-mails partent tout seuls", <>Au client : la confirmation, le paiement reçu, un changement ou une annulation, les informations d’arrivée deux jours avant, un mot le lendemain de l’arrivée, les informations de départ la veille, puis la demande d’avis Google. À un affilié : la bienvenue avec son lien, chaque réservation qui lui est comptée ou qui change, chaque commission acquise ou annulée, son nouveau taux, et un relevé le 1er du mois. À vous : chaque réservation et chaque message. Ceux d’une réservation sont listés en bas de sa page.</>],
  ["a", "Écrire ce que le client reçoit avant son arrivée", <>Dans {go("/gestion/appartements", "Appartements")}, ouvrez l’appartement, puis « Accueil du client » : comment entrer, le Wi-Fi et ce qu’il faut faire avant de partir.</>],
  ["a", "Demander un avis Google aux clients", <>Collez le lien de votre fiche Google dans {go("/gestion/reglages#emails", "Réglages")}. Chaque client le reçoit le lendemain de son départ, avec un seul rappel.</>],
  ["a", "Garder une copie de tout", <>Le site se copie tout seul chaque jour. Une fois par mois, ouvrez {go("/gestion/reglages#sauvegardes", "Réglages")}, « Télécharger une sauvegarde », et gardez le fichier sur votre ordinateur ou une clé USB.</>],
  ["a", "Répondre à quelqu’un qui demande ses informations", <>La loi lui permet de les voir, de les corriger ou de les faire supprimer. Pour ses réservations, cherchez son nom dans {go("/gestion/reservations", "Réservations")}. Un message se supprime dans {go("/gestion/messages", "Messages")}. Un affilié se supprime sur sa fiche, dans {go("/gestion/affilies", "Affiliés")}. Pour supprimer un compte client ou une réservation, écrivez à la personne qui s’occupe du site.</>],
  ["acl", "Retrouver ses changements sur un autre téléphone ou dans un autre navigateur", "Connectez-vous avec le même e-mail et le même mot de passe : tout y est. Un changement est gardé dès que le site le confirme en bas de l’écran. La connexion se demande une fois par navigateur, puis tous les quatorze jours."],
  ["a", "Savoir ce qui s’enregistre tout seul", "La fiche d’un appartement, l’accueil du client, les légendes des photos et les réglages : dès que vous quittez un champ. « Annuler », en bas de l’écran, revient en arrière. Les prix, les réservations, les commissions et le RIB s’enregistrent avec leur bouton, et le site vous prévient si vous partez sans l’avoir touché."],
  ["a", "Donner un nouveau mot de passe", <>Dans {go("/gestion/equipe", "Équipe")}, ouvrez la personne, puis créez un nouveau mot de passe.</>],
];
const letters = { admin: "a", commercial: "c", accueil: "l" };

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
