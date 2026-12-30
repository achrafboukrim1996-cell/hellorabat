"use client";
import { useEffect, useId, useRef } from "react";
import { BoxField, Submit, Trap, useForm } from "./form";

// The field to correct for each answer of the server
const fieldOf = { name: "name", phone: "phone", phoneKnown: "phone", email: "email", known: "email", bank: "bank", current: "current", short: "password", wrong: "password", team: "email", wrongPassword: "password", guest: "password", terms: "terms" };
const wrongField = (answer) => fieldOf[answer];

// Login, sign-up, password and details forms. The action answers "sent" (the form gives way to a message),
// "saved" (the form stays), or a key of t.errors. `accept` is what has to be ticked before going on.
export default function AccountForm({ action, fields, hidden = {}, trap, accept, button, sending, show, errors, sent, saved, children }) {
  const { answer, wrong, pending, run, props } = useForm(action, wrongField);
  const message = useRef(null);
  const status = useId();

  useEffect(() => {
    if (answer === "sent") message.current.focus();
  }, [answer]);

  if (answer === "sent") return <p ref={message} className="account-sent" role="status" tabIndex={-1}>{sent}</p>;

  return (
    <form {...props} action={run}>
      {Object.entries(hidden).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      {trap && <Trap />}
      {fields.map((field) => (
        <BoxField key={field.name} {...field} show={field.type === "password" ? show : undefined} error={wrong === field.name && errors[answer]} errorId={status} />
      ))}
      {accept && (
        <div className="box-field is-full">
          <label className="accept"><input type="checkbox" name="terms" required aria-invalid={wrong === "terms" || undefined} aria-describedby={wrong === "terms" ? status : undefined} /><span>{accept}</span></label>
          {wrong === "terms" && <p className="contact-status is-error" id={status} role="alert">{errors.terms}</p>}
        </div>
      )}
      <div className="is-full">
        <Submit pending={pending} sending={sending}>{button}</Submit>
        <p className={answer === "saved" ? "contact-status" : "contact-status is-error"} role="alert">{!wrong && (answer === "saved" ? saved : errors[answer])}</p>
        {children}
      </div>
    </form>
  );
}
