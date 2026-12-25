"use client";
import { startTransition, useActionState, useEffect, useId, useRef } from "react";

// The field to correct for each answer of the server
const fieldOf = { name: "name", phone: "phone", email: "email", city: "city", bank: "bank", current: "current", short: "password", wrong: "password", wrongPassword: "password" };

// Login, sign-up, password and details forms. The action answers "sent" (the form gives way to a message),
// "saved" (the form stays), or a key of t.errors.
export default function AccountForm({ action, fields, hidden = {}, trap, button, sending, errors, sent, saved, children }) {
  const [state, run, pending] = useActionState(action, null);
  const form = useRef(null);
  const message = useRef(null);
  const status = useId();
  const wrong = fieldOf[state];

  useEffect(() => {
    if (wrong) form.current.elements[wrong]?.focus();
    if (state === "sent") message.current.focus();
  }, [state, wrong]);

  function submit(e) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    if (!pending) startTransition(() => run(data));
  }

  if (state === "sent") return <p ref={message} className="account-sent" role="status" tabIndex={-1}>{sent}</p>;

  return (
    <form ref={form} className="contact-form" action={run} onSubmit={submit} noValidate>
      {Object.entries(hidden).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
      {trap && <input className="trap" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />}
      {fields.map(({ label, ...field }) => (
        <label key={field.name} className="is-full">
          <span>{label}</span>
          <input {...field} aria-invalid={wrong === field.name || undefined} aria-describedby={wrong === field.name ? status : undefined} />
        </label>
      ))}
      <div className="is-full">
        <button className="btn" aria-disabled={pending}>{pending ? sending : button}</button>
        <p className={state === "saved" ? "contact-status" : "contact-status is-error"} id={status} role="alert">{!pending && (state === "saved" ? saved : errors[state])}</p>
        {children}
      </div>
    </form>
  );
}
