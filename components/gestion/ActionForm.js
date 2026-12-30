"use client";
import { startTransition, useActionState, useEffect, useRef, useState } from "react";
import { CopyButton } from "../Copy";
import { confirmFirst, say } from "./Live";

// Every form of the team area. `ask` asks for confirmation first, `reset` empties the form once it is saved,
// `save` is the label of a button that comes up, and stays in view, as soon as something has changed: for long forms.
// `auto` saves as soon as a value changes.
export default function ActionForm({ action, ask, reset, save, auto, className = "", children }) {
  // The answer is given at the bottom of the screen: it is still there when the action takes the form away
  const [state, run, pending] = useActionState(async (before, data) => {
    const next = await action(before, data);
    if (next?.ok && !next.secret) say(next.ok);
    return next;
  }, null);
  const [changed, setChanged] = useState(false);
  const form = useRef(null);

  useEffect(() => {
    if (!state?.ok) return;
    setChanged(false);
    if (reset) form.current.reset();
  }, [reset, state]);

  async function submit(e) {
    e.preventDefault();
    if (pending && !auto) return;
    const data = new FormData(e.currentTarget);
    const button = e.nativeEvent.submitter;
    if (ask && !(await confirmFirst(ask, button?.title || button?.textContent || "Confirmer"))) return;
    startTransition(() => run(data));
  }

  function undo() {
    form.current.reset();
    setChanged(false);
  }

  const error = !pending && state?.error;
  return (
    <form ref={form} className={className} onSubmit={submit} onInput={save ? () => setChanged(true) : undefined} onChange={auto ? (e) => e.currentTarget.requestSubmit() : undefined} aria-busy={pending}>
      {children}
      {save ? changed && (
        <div className="g-bar">
          <p className={error ? "is-error" : undefined} role={error ? "alert" : undefined}>{error || "Modifications non enregistrées"}</p>
          <button type="button" className="g-bar-undo" onClick={undo}>Annuler</button>
          <button className="btn g-btn">{save}</button>
        </div>
      ) : error ? <p className="g-state is-error" role="alert">{error}</p> : !pending && state?.secret && (
        <div className="g-secret" role="status">
          <p>{state.ok}</p>
          <p>Mot de passe de {state.email} : <code>{state.secret}</code></p>
          <CopyButton className="g-chip" label="Copier l’accès complet" text={`${window.location.origin}/connexion\nE-mail : ${state.email}\nMot de passe : ${state.secret}`} />
          <small>Il ne sera plus affiché. Collez-le dans un message à la personne, elle pourra le changer une fois connectée.</small>
        </div>
      )}
    </form>
  );
}
