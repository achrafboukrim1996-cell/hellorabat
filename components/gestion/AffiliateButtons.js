import { decideAffiliate } from "@/app/gestion/actions";
import ActionForm from "./ActionForm";

// What the owner can do with an affiliate: suspend them, or let them back in
export default function AffiliateButtons({ person: { id, name, status } }) {
  if (status === "active") {
    return (
      <ActionForm action={decideAffiliate.bind(null, id, "suspended")} ask={`Suspendre ${name} ? Son lien ne comptera plus de nouvelles réservations.`}>
        <button className="g-link is-danger">Suspendre</button>
      </ActionForm>
    );
  }
  return <ActionForm action={decideAffiliate.bind(null, id, "active")}><button className="btn g-btn is-small">{status === "suspended" ? "Réactiver" : "Activer"}</button></ActionForm>;
}
