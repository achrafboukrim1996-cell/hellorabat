import { plural } from "./booking";

const count = (forms, n, t) => (n > 0 ? plural(forms, n, t.locale) : "");

// Short lines describing an apartment: people and bedrooms, beds, bathrooms
export function facts(t, a) {
  const f = t.apartment;
  const list = (parts) => parts.filter(Boolean).join(t.lang === "ar" ? "، " : ", ");
  return [
    list([count(t.booking.guestCount, a.capacity, t), a.bedrooms ? count(f.bedrooms, a.bedrooms, t) : f.studio]),
    list([count(f.double, a.beds_double, t), count(f.single, a.beds_single, t), count(f.sofa, a.beds_sofa, t)]),
    list([count(f.bathrooms, a.bathrooms, t), a.floor === null ? "" : a.floor === 0 ? f.ground : count(f.floor, a.floor, t)]),
  ].filter(Boolean);
}

export const placeOf = (a) => [a.district, a.city].filter(Boolean).join(", ");
