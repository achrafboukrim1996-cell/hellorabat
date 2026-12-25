"use client";
import { useState } from "react";
import { projects } from "@/lib/data";

// NOTE: front-end only — wire onSubmit to an email service / API route before going live.
export default function ContactForm({ project = "", title = "Je suis intéressé(e)" }) {
  const [sent, setSent] = useState(false);
  return (
    <div className="form-box">
      <h3>{title}</h3>
      {sent ? (
        <p>Merci ! Votre demande a bien été envoyée. Un conseiller vous recontacte très rapidement.</p>
      ) : (
        <form className="form" onSubmit={(e) => { e.preventDefault(); setSent(true); }}>
          <input required name="nom" placeholder="Nom complet *" />
          <input required type="tel" name="tel" placeholder="Téléphone *" />
          <input required type="email" name="email" placeholder="Email *" />
          <select name="projet" defaultValue={project}>
            <option value="">Projet concerné</option>
            {projects.map((p) => <option key={p.slug} value={p.name}>{p.name}</option>)}
          </select>
          <textarea name="message" rows={4} placeholder="Votre message" />
          <button className="btn-solid label" type="submit">Envoyer ma demande</button>
        </form>
      )}
    </div>
  );
}
