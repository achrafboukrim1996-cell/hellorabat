"use client";
import { startTransition, useActionState, useEffect, useRef } from "react";
import CopyButton from "./CopyButton";

// Every form of the team area. `ask` asks for confirmation first, `reset` empties the form once it is saved,
// `save` is the label of a button that stays in view with the answer next to it, for long forms.
// `auto` saves as soon as a value changes.
export default function ActionForm({ action, ask, reset, save, auto, className = "", children }) {
  const [state, run, pending] = useActionState(action, null);
  const form = useRef(null);

  useEffect(() => {
    if (reset && state?.ok) form.current.reset();
  }, [reset, state]);

  function submit(e) {
    e.preventDefault();
    if ((pending && !auto) || (ask && !window.confirm(ask))) return;
    const data = new FormData(e.currentTarget);
    startTransition(() => run(data));
  }

  const answer = state && !pending && (
    <div className={state.error ? "g-state is-error" : "g-state"} role="status">
      {state.error ?? state.ok}
      {state.secret && (
        <p className="g-secret">
          Mot de passe de {state.email} : <code>{state.secret}</code> <CopyButton label="Copier l’accès complet" text={`${window.location.origin}/connexion\nE-mail : ${state.email}\nMot de passe : ${state.secret}`} />
          <small>Il ne sera plus affiché. Collez-le dans un message à la personne, elle pourra le changer une fois connectée.</small>
        </p>
      )}
    </div>
  );

  return (
    <form ref={form} className={className} onSubmit={submit} onChange={auto ? (e) => e.currentTarget.requestSubmit() : undefined} aria-busy={pending}>
      {children}
      {save ? <div className="g-bar"><button className="btn g-btn">{save}</button>{answer}</div> : answer}
    </form>
  );
}
