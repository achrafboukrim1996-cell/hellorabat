"use client";
import { reserve } from "@/app/actions";
import { BoxField, Submit, Trap, useForm } from "./form";

const fields = [
  { name: "name", autoComplete: "name", required: true },
  { name: "phone", type: "tel", autoComplete: "tel", dir: "ltr", required: true, half: true },
  { name: "email", type: "email", autoComplete: "email", dir: "ltr", half: true },
];
const wrongField = (answer) => fields.find((f) => f.name === answer)?.name;

// `forGuest`: an affiliate books for somebody else, so the browser must not offer their own name
export default function CheckoutForm({ t, hidden, disabled, total, note, forGuest, children }) {
  const { answer, wrong, pending, props } = useForm(reserve, wrongField);
  const message = t.errors[answer];

  return (
    <form {...props}>
      {Object.entries(hidden).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      <Trap />
      {fields.map((f) => (
        <BoxField key={f.name} {...f} label={t[f.name]} autoComplete={forGuest ? "off" : f.autoComplete} error={wrong === f.name && message} errorId="checkout-status" />
      ))}
      <fieldset className="choices is-full">
        <legend>{t.payment}</legend>
        {["cash", "transfer"].map((value, i) => (
          <label key={value}><input type="radio" name="payment" value={value} defaultChecked={i === 0} /><span>{t[value]}</span></label>
        ))}
      </fieldset>
      <BoxField area label={t.note} name="note" rows="3" maxLength={1000} />
      <div className="is-full">
        <p className="checkout-total"><strong>{total}</strong> {note}</p>
        <Submit pending={pending} sending={t.sending} disabled={disabled}>{t.confirm}</Submit>
        <p className="contact-status is-error" id={wrong ? undefined : "checkout-status"} role="alert">{!wrong && message}</p>
        {children}
      </div>
    </form>
  );
}
