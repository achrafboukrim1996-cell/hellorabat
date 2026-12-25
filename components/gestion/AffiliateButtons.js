import { decideAffiliate } from "@/app/gestion/actions";
import ActionForm from "./ActionForm";

const actions = {
  pending: [["active", "Valider"], ["refused", "Refuser"]],
  active: [["suspended", "Suspendre"]],
  refused: [["active", "Valider"]],
  suspended: [["active", "Réactiver"]],
};
const ask = { refused: (name) => `Refuser la demande de ${name} ?`, suspended: (name) => `Suspendre ${name} ? Son lien ne comptera plus de nouvelles réservations.` };

// What the owner can do with an affiliate, according to where they stand
export default function AffiliateButtons({ person: { id, name, status } }) {
  return (
    <div className="g-row">
      {actions[status].map(([to, label]) => (
        <ActionForm key={to} action={decideAffiliate.bind(null, id, to)} ask={ask[to]?.(name)}>
          <button className={to === "active" ? "btn g-btn is-small" : "g-link is-danger"}>{label}</button>
        </ActionForm>
      ))}
    </div>
  );
}
