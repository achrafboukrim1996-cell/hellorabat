import Link from "next/link";
import { formatDate } from "@/lib/dates";
import { decimal } from "@/lib/pricing";

export const day = (date) => formatDate(date, "fr-FR", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
export const shortDay = (date) => formatDate(date, "fr-FR", { day: "numeric", month: "short" });
export const plainDay = (date) => formatDate(date, "fr-FR", { day: "numeric", month: "short", year: "numeric" });
export const monthName = (month) => formatDate(`${month}-01`, "fr-FR", { month: "long", year: "numeric" });
export const moment = (iso) => new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Casablanca" }).format(new Date(iso));

export function Head({ title, sub, back, children }) {
  return (
    <div className="g-head">
      <div>
        {back && <Link className="g-back" href={back.href}>← {back.label}</Link>}
        <h1>{title}</h1>
        {sub && <p className="g-sub">{sub}</p>}
      </div>
      {children && <div className="g-head-links">{children}</div>}
    </div>
  );
}

// `side` puts the title next to the content on wide screens: for forms, whose fields would otherwise be far too wide
export function Card({ title, note, side, children, id }) {
  const head = <>{title && <h2>{title}</h2>}{note && <p className="g-note">{note}</p>}</>;
  if (side) return <section className="g-card is-side" id={id}><div>{head}</div><div className="g-card-in">{children}</div></section>;
  return <section className="g-card" id={id}>{head}{children}</section>;
}

export const Field = ({ label, hint, wide, ...props }) => (
  <label className={wide ? "g-field is-wide" : "g-field"}><span>{label}</span><input {...props} />{hint && <small>{hint}</small>}</label>
);
export const Area = ({ label, hint, ...props }) => (
  <label className="g-field is-wide"><span>{label}</span><textarea rows="4" {...props} />{hint && <small>{hint}</small>}</label>
);
export const Select = ({ label, hint, options, ...props }) => (
  <label className="g-field"><span>{label}</span><select {...props}>{options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select>{hint && <small>{hint}</small>}</label>
);

export function Rate({ rate, optional, hint }) {
  return (
    <>
      <Select label="Type de commission" name="rate_type" defaultValue={rate?.rate_type} options={[["percent", "Pourcentage du séjour"], ["fixed", "Montant fixe par réservation, en DH"]]} />
      <Field label="Taux ou montant" name="rate_value" inputMode="decimal" defaultValue={rate && decimal(rate.rate_value)} maxLength={12} required={!optional} hint={hint} />
    </>
  );
}

export const Tag = ({ tone = "", children }) => <span className={`g-tag ${tone && `is-${tone}`}`}>{children}</span>;
export const Empty = ({ children }) => <p className="g-empty">{children}</p>;
export const Save = ({ children = "Enregistrer" }) => <button className="btn g-btn">{children}</button>;
