"use client";
import { startTransition, useActionState, useEffect, useRef } from "react";
import { reserve } from "@/app/actions";

const fields = [
  { name: "name", autoComplete: "name", required: true },
  { name: "phone", type: "tel", autoComplete: "tel", dir: "ltr", required: true },
  { name: "email", type: "email", autoComplete: "email", dir: "ltr" },
];

// `forGuest`: an affiliate books for somebody else, so the browser must not offer their own name
export default function CheckoutForm({ t, hidden, disabled, total, note, forGuest }) {
  const [error, run, pending] = useActionState(reserve, null);
  const form = useRef(null);
  const wrongField = fields.some((f) => f.name === error);

  useEffect(() => {
    if (wrongField) form.current.elements[error].focus();
  }, [error, wrongField]);

  function submit(e) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    if (!pending) startTransition(() => run(data));
  }

  return (
    <form ref={form} className="contact-form" onSubmit={submit} noValidate>
      {Object.entries(hidden).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      {/* left empty by people, filled in by robots */}
      <input className="trap" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />
      {fields.map((f) => (
        <label key={f.name} className={f.name === "name" ? "is-full" : ""}>
          <span>{t[f.name]}</span>
          <input {...f} autoComplete={forGuest ? "off" : f.autoComplete} aria-invalid={error === f.name || undefined} aria-describedby={error === f.name ? "checkout-status" : undefined} />
        </label>
      ))}
      <fieldset className="choices is-full">
        <legend>{t.payment}</legend>
        {["cash", "transfer"].map((value, i) => (
          <label key={value}><input type="radio" name="payment" value={value} defaultChecked={i === 0} /><span>{t[value]}</span></label>
        ))}
      </fieldset>
      <label className="is-full"><span>{t.note}</span><textarea name="note" rows="3" maxLength={1000} /></label>
      <div className="is-full">
        <p className="checkout-total"><strong>{total}</strong> {note}</p>
        <button className="btn" disabled={disabled} aria-disabled={pending}>{pending ? t.sending : t.confirm}</button>
        <p className="contact-status is-error" id="checkout-status" role="alert">{!pending && t.errors[error]}</p>
      </div>
    </form>
  );
}
