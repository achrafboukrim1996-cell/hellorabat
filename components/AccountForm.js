"use client";
import { startTransition, useActionState, useEffect, useRef } from "react";

// The field to correct for each answer of the server
const fieldOf = { name: "name", email: "email", short: "password", wrong: "password", wrongPassword: "password" };

// Login, sign-up and password forms. The action answers "sent", or a key of t.errors.
export default function AccountForm({ action, fields, hidden = {}, trap, button, sending, errors, sent, children }) {
  const [state, run, pending] = useActionState(action, null);
  const form = useRef(null);
  const message = useRef(null);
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
          <input {...field} aria-invalid={wrong === field.name || undefined} aria-describedby={wrong === field.name ? "account-status" : undefined} />
        </label>
      ))}
      <div className="is-full">
        <button className="btn" aria-disabled={pending}>{pending ? sending : button}</button>
        <p className="contact-status is-error" id="account-status" role="alert">{!pending && errors[state]}</p>
        {children}
      </div>
    </form>
  );
}
