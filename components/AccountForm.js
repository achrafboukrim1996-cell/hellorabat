"use client";
import { useEffect, useId, useRef } from "react";
import { BoxField, Submit, Trap, useForm } from "./form";

// The field to correct for each answer of the server
const fieldOf = { name: "name", phone: "phone", email: "email", city: "city", bank: "bank", current: "current", short: "password", wrong: "password", wrongPassword: "password" };
const wrongField = (answer) => fieldOf[answer];

// Login, sign-up, password and details forms. The action answers "sent" (the form gives way to a message),
// "saved" (the form stays), or a key of t.errors.
export default function AccountForm({ action, fields, hidden = {}, trap, button, sending, show, errors, sent, saved, children }) {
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
      <div className="is-full">
        <Submit pending={pending} sending={sending}>{button}</Submit>
        <p className={answer === "saved" ? "contact-status" : "contact-status is-error"} role="alert">{!wrong && (answer === "saved" ? saved : errors[answer])}</p>
        {children}
      </div>
    </form>
  );
}
