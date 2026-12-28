"use client";
import { useEffect } from "react";
import { sendMessage } from "@/app/actions";
import { BoxField, Submit, Trap, useForm } from "./form";

const firstEmpty = (answer, form) => (answer === "missing" ? [...form.elements].find((el) => el.required && !el.value.trim())?.name : "");

export default function ContactForm({ lang, t, sending, about, children }) {
  const { answer, wrong, pending, form, props } = useForm(sendMessage, firstEmpty);
  const sent = answer === "sent";
  const error = (name) => (wrong === name ? { error: t[answer], errorId: "contact-error" } : null);

  useEffect(() => {
    if (sent) form.current.reset();
  }, [sent, form]);

  return (
    <form {...props}>
      <input type="hidden" name="lang" value={lang} />
      <Trap />
      <BoxField half label={t.name} name="name" autoComplete="name" maxLength={120} required {...error("name")} />
      <BoxField half label={t.contact} name="contact" autoComplete="email" maxLength={160} required {...error("contact")} />
      <BoxField area label={t.message} name="message" rows="6" maxLength={3000} defaultValue={about} required {...error("message")} />
      <div className="is-full">
        <Submit pending={pending} sending={sending}>{t.send}</Submit>
        <p className={answer && !sent ? "contact-status is-error" : "contact-status"} role="status">{!wrong && t[answer]}</p>
        {children}
      </div>
    </form>
  );
}
