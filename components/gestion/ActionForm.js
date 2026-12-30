"use client";
import { startTransition, useActionState, useEffect, useRef } from "react";
import { CopyButton } from "../Copy";
import { confirmFirst, isTyped, mark, noAnswer, say, watch } from "./Live";

const isBox = (el) => el.type === "checkbox" || el.type === "radio";
const isText = (el) => el.matches('input:not([type="file"]), textarea');
const written = (el) => el.defaultValue.replaceAll("\r\n", "\n");
const hasCursor = (el) => el === document.activeElement;

// The names of the fields that differ
const text = (data, name) => data.getAll(name).map((v) => v.trim()).join("\n");
const changes = (old, now) => [...new Set([...old.keys(), ...now.keys()])].filter((name) => text(old, name) !== text(now, name));

// What the site holds, as its last answer wrote it in the page. React leaves the default of a number alone while it has the cursor.
function readSaved(form, before) {
  const data = new FormData();
  for (const el of form.elements) {
    if (!el.name) continue;
    if (!isBox(el)) data.append(el.name, el.type === "number" && hasCursor(el) ? before?.get(el.name) ?? el.value : written(el));
    else if (el.defaultChecked) data.append(el.name, el.value);
  }
  return data;
}

// Shows what the site holds now, except in the fields to `keep`: one that was typed in ignores what the server says
function showSaved(form, keep = []) {
  for (const el of form.elements) {
    if (keep.includes(el.name)) continue;
    if (isBox(el)) el.checked = el.defaultChecked;
    // The field being written in keeps its cursor and its last space
    else if (isText(el) && !(hasCursor(el) && (el.type === "number" || el.value.trim() === written(el).trim()))) el.value = written(el);
  }
}

// Puts back what these fields held
function putBack(form, old, names) {
  for (const el of form.elements) {
    if (!names.includes(el.name)) continue;
    if (isBox(el)) el.checked = old.getAll(el.name).includes(el.value);
    else el.value = old.get(el.name) ?? "";
  }
}

// Tells the server which fields to save: another browser may have written in the others since
function only(data, names) {
  const sent = new FormData();
  for (const [name, value] of data) sent.append(name, value);
  for (const name of names) sent.append("changed", name);
  return sent;
}

// Every form of the team area. `ask` asks for confirmation first, `reset` empties the form once it is saved.
// `live` saves by itself and has no button: a field when it is left, a long text at each pause. Not for what
// touches money or sends an e-mail: half a price must never be on the site.
// `auto` sends a list as soon as another value is chosen.
export default function ActionForm({ action, ask, reset, live, auto, className = "", children }) {
  const form = useRef(null);
  const edits = useRef({ made: 0, sent: 0 });
  const held = useRef(null); // live: what the site holds, to be able to go back to it
  const timer = useRef(null);

  // The answer is given at the bottom of the screen: it is still there when the action takes the form away
  const [state, run, pending] = useActionState(async (before, { data, made, done }) => {
    mark(form.current, { busy: true });
    const old = held.current;
    const names = live && changes(old, data);
    const same = live && !names.length; // written, then put back as it was
    let next = null;
    try {
      if (!same) next = await action(before, live ? only(data, names) : data);
    } catch (error) {
      next = noAnswer(error, live);
    }
    mark(form.current, { busy: false });
    if (next?.ok || same) {
      if (made === edits.current.made) { // else something was typed since, and is not saved yet
        edits.current.sent = made;
        clearTimeout(timer.current);
        mark(form.current, { typed: false });
      }
      if (live) held.current = data;
      const news = done ?? next?.ok;
      if (news && !next?.secret) say(news, live && !done ? () => goBack(old, names) : undefined);
    } else {
      edits.current.sent = -1; // the same text may be sent again
      say(""); // the last "Enregistré" would say the opposite
      if (next?.again && form.current) timer.current = setTimeout(saveNow, 8000);
    }
    return next;
  }, null);

  function send(done) {
    clearTimeout(timer.current);
    edits.current.sent = edits.current.made;
    mark(form.current, { busy: true });
    const sent = { data: new FormData(form.current), made: edits.current.made, done };
    startTransition(() => run(sent));
  }

  // `show` points at the field that stops the form
  function saveNow(show) {
    if (!form.current || edits.current.sent === edits.current.made) return;
    if (show === true ? form.current.reportValidity() : form.current.checkValidity()) send();
  }

  // The page may have been left since: then nothing else is being written in this form
  function goBack(old, names) {
    const done = "Changement annulé.";
    if (form.current) {
      putBack(form.current, old, names);
      edits.current.made += 1;
      mark(form.current, { typed: true });
      return send(done);
    }
    startTransition(async () => {
      const next = await action(null, only(old, names)).catch((error) => noAnswer(error));
      say(next?.ok ? done : next?.error);
    });
  }

  useEffect(() => {
    const el = form.current;
    const forget = watch(el, live ? saveNow : undefined);
    // The browser's own "change", when a field is left: the one of React comes at every letter
    const left = () => saveNow(true);
    if (live) el.addEventListener("change", left);
    return () => {
      forget();
      clearTimeout(timer.current);
      el.removeEventListener("change", left);
    };
  }, []);

  // The page is back from the server
  useEffect(() => {
    if (!live) return void (isTyped(form.current) || showSaved(form.current));
    const old = held.current;
    showSaved(form.current, old ? changes(old, new FormData(form.current)) : []);
    held.current = readSaved(form.current, old);
  }, [children, live]);

  useEffect(() => {
    if (reset && state?.ok && !isTyped(form.current)) form.current.reset();
  }, [reset, state]);

  async function submit(e) {
    e.preventDefault();
    if (live) return saveNow(true);
    if (pending && !auto) return;
    const button = e.nativeEvent.submitter;
    if (ask && !(await confirmFirst(ask, button?.title || button?.textContent || "Confirmer"))) return;
    send();
  }

  function input(e) {
    if (auto) return;
    edits.current.made += 1;
    mark(form.current, { typed: true });
    if (!live) return;
    clearTimeout(timer.current);
    if (e.target.type === "textarea") timer.current = setTimeout(saveNow, 2500);
  }

  const error = (live || !pending) && state?.error;
  return (
    <form ref={form} className={className} onSubmit={submit} onInput={input} onChange={auto ? (e) => e.currentTarget.requestSubmit() : undefined} aria-busy={live ? undefined : pending}>
      {children}
      {error && live ? (
        <div className="g-bar" role="alert">
          <p>{error}</p>
          {!state.again && <button type="button" className="g-undo" onClick={() => goBack(held.current, changes(held.current, new FormData(form.current)))}>Annuler</button>}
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
