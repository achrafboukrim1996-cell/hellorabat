"use client";
import { useRef, useState } from "react";
import { airbnbContactUrl, channel, messageUrl } from "@/lib/booking";

// There is no mail server behind this form: it writes the message and hands it to WhatsApp, the e-mail app or Airbnb.
export default function ContactForm({ lang, t }) {
  const [status, setStatus] = useState("");
  const message = useRef(null);

  async function submit(e) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    const get = (name) => String(data.get(name) ?? "").trim();
    if (!get("message")) {
      setStatus("missing");
      message.current.focus();
      return;
    }
    setStatus("");
    const signature = [get("name"), get("dates")].filter(Boolean).join("\n");
    const text = [get("message"), signature].filter(Boolean).join("\n\n");

    if (channel === "email") {
      window.location.href = messageUrl(text, t.subject);
      return;
    }
    if (channel === "whatsapp") {
      window.open(messageUrl(text), "_blank", "noopener");
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setStatus("copied");
      window.open(airbnbContactUrl(lang), "_blank", "noopener");
    } catch {
      setStatus("notCopied");
    }
  }

  return (
    <form className="contact-form" onSubmit={submit} noValidate>
      <label><span>{t.name}</span><input name="name" autoComplete="name" /></label>
      <label><span>{t.dates}</span><input name="dates" autoComplete="off" /></label>
      <label className="is-full">
        <span>{t.message}</span>
        <textarea ref={message} name="message" rows="6" aria-required="true" aria-invalid={status === "missing" || undefined} aria-describedby="contact-status" />
      </label>
      <div className="is-full">
        <button className="btn">{t.send}</button>
        <p className="contact-status" id="contact-status" role="status">
          {t[status] ?? (channel === "airbnb" ? t.help : "")}{" "}
          {(status === "copied" || status === "notCopied") && <a className="link" href={airbnbContactUrl(lang)} target="_blank" rel="noopener noreferrer">{t.open}</a>}
        </p>
      </div>
    </form>
  );
}
