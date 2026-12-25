"use client";
import { startTransition, useActionState, useEffect, useRef } from "react";
import { sendMessage } from "@/app/actions";

export default function ContactForm({ lang, t, sending, about }) {
  const [status, run, pending] = useActionState(sendMessage, null);
  const form = useRef(null);

  useEffect(() => {
    if (status === "sent") form.current.reset();
    if (status === "missing") [...form.current.elements].find((el) => el.required && !el.value.trim())?.focus();
  }, [status]);

  function submit(e) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    if (!pending) startTransition(() => run(data));
  }

  return (
    <form ref={form} className="contact-form" onSubmit={submit} noValidate>
      <input type="hidden" name="lang" value={lang} />
      <input className="trap" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />
      <label><span>{t.name}</span><input name="name" autoComplete="name" maxLength={120} required /></label>
      <label><span>{t.contact}</span><input name="contact" autoComplete="email" maxLength={160} required /></label>
      <label className="is-full"><span>{t.message}</span><textarea name="message" rows="6" maxLength={3000} defaultValue={about} required /></label>
      <div className="is-full">
        <button className="btn" aria-disabled={pending}>{pending ? sending : t.send}</button>
        <p className={`contact-status ${status && status !== "sent" ? "is-error" : ""}`} role="status">{!pending && t[status]}</p>
      </div>
    </form>
  );
}
