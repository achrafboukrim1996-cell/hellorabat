import { removeRate, saveRate } from "@/app/gestion/actions";
import { rateText } from "@/lib/pricing";
import ActionForm from "./ActionForm";
import { Rate, Save, Select } from "./ui";

// The apartments with a rate of their own, for one person or (without a userId) for everybody
export default function ApartmentRates({ userId = null, rates, apartments }) {
  const own = apartments.map((a) => ({ ...a, rate: rates.find((r) => r.apartment_id === a.id) })).filter((a) => a.rate);
  return (
    <>
      {own.length > 0 && (
        <ul className="g-plain">
          {own.map(({ id, name, rate }) => (
            <li key={id}>
              <span>{name} : <strong>{rateText(rate.rate_type, rate.rate_value)}</strong></span>
              <ActionForm action={removeRate.bind(null, userId, id)}><button className="g-link is-danger" aria-label={`Retirer le taux de ${name}`}>Retirer</button></ActionForm>
            </li>
          ))}
        </ul>
      )}
      <ActionForm action={saveRate.bind(null, userId)} className="g-form" reset>
        <Select label="Appartement" name="apartment" options={apartments.map((a) => [a.id, a.name])} />
        <Rate />
        <Save>Enregistrer ce taux</Save>
      </ActionForm>
    </>
  );
}
