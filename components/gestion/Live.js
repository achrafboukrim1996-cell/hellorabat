"use client";
import { unstable_isUnrecognizedActionError as isOldPage, unstable_rethrow, usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

// What belongs to the whole space, once on the page: the question before an action or before leaving something that is not
// saved, the answer after an action, the line that shows the next page is on its way, and the rows of the tables, which
// open wherever they are pressed.
const space = {};

export const say = (text, undo) => space.say?.(text, undo); // `undo` adds a button that goes back, no text takes the last one away
export const going = (on) => space.going?.(on);
// `text` starts with the question, what follows explains it. `yes` is the word on the button.
export const confirmFirst = (text, yes) => (space.ask ? space.ask(text, yes) : Promise.resolve(window.confirm(text)));

// What to say when an action brought no answer. A redirection goes through here too, and must go on.
// `live`: the form will try again by itself.
export function noAnswer(error, live) {
  unstable_rethrow(error);
  if (isOldPage(error)) return { error: "Le site vient d’être mis à jour et cette page est trop ancienne. Rechargez-la, puis recommencez." };
  return live ? { again: true, error: "Pas encore enregistré : le site ne répond pas. Gardez cette page ouverte, il réessaie tout seul." } : { error: "Le site n’a pas répondu. Vérifiez votre connexion, puis réessayez." };
}

// The forms of the page: `typed` when one holds something that is not saved, `busy` while it is being sent,
// `save` for those that save by themselves
const forms = new Map();
export function watch(form, save) {
  forms.set(form, { save, typed: false, busy: false });
  return () => forms.delete(form);
}
export const mark = (form, news) => Object.assign(forms.get(form) ?? {}, news);
export const isTyped = (form) => Boolean(forms.get(form)?.typed);
const some = (key) => [...forms.values()].some((f) => f[key]);
const typed = () => some("typed");
const forget = () => { for (const f of forms.values()) f.typed = false; };

// Saves now what saves by itself. True when nothing is left that would be lost.
async function saved() {
  for (const f of forms.values()) if (f.typed) f.save?.();
  for (let i = 0; i < 80 && some("busy"); i++) await new Promise((done) => setTimeout(done, 100));
  return !typed();
}

// The address a click opens in this tab, unless it stays on the same page or only downloads a file
function opening(e) {
  const a = e.target.closest?.("a[href]");
  if (!a || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || a.target === "_blank" || a.hasAttribute("download")) return null;
  const { origin, pathname, search, hash } = new URL(a.href);
  if (origin !== location.origin || pathname.startsWith("/gestion/export") || pathname + search === location.pathname + location.search) return null;
  return { a, pathname, to: pathname + search + hash };
}

function Unsaved() {
  const router = useRouter();

  useEffect(() => {
    const sure = async () => {
      if (await saved()) return true;
      const yes = await confirmFirst("Quitter sans enregistrer ? Ce que vous avez changé sur cette page sera perdu.", "Quitter");
      if (yes) forget();
      return yes;
    };
    const click = async (e) => {
      const next = typed() && opening(e);
      if (!next) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      going();
      if (await sure()) router.push(next.to);
      else going(false);
    };
    // The back button has already changed the address: it is put back first, before the site shows the other page
    let restoring = false;
    const back = async (e) => {
      if (!restoring && !typed()) return;
      e.stopImmediatePropagation();
      if (restoring) return void (restoring = false);
      restoring = true;
      history.go(1);
      if (await sure()) history.back();
    };
    const close = (e) => {
      if (!typed()) return;
      e.preventDefault();
      saved();
    };
    // Another window, another app: a phone may never bring this page back
    const away = () => { if (document.visibilityState === "hidden" || !document.hasFocus()) saved(); };
    document.addEventListener("click", click, true);
    window.addEventListener("popstate", back, true);
    window.addEventListener("beforeunload", close);
    window.addEventListener("blur", away);
    document.addEventListener("visibilitychange", away);
    return () => {
      document.removeEventListener("click", click, true);
      window.removeEventListener("popstate", back, true);
      window.removeEventListener("beforeunload", close);
      window.removeEventListener("blur", away);
      document.removeEventListener("visibilitychange", away);
    };
  }, [router]);

  // Back on this page after another browser, another tab or another app: it shows what was saved there in the meantime.
  // The first request is only there to know that the connection works, without it the page would give way to an error.
  useEffect(() => {
    let last = Date.now();
    const again = async () => {
      if (document.visibilityState !== "visible" || typed() || Date.now() - last < 3000) return;
      last = Date.now();
      const { ok } = await fetch("/robots.txt", { method: "HEAD", cache: "no-store" }).catch(() => ({}));
      if (!ok || typed()) return;
      if (document.activeElement?.type === "number") document.activeElement.blur(); // React never updates the one that has the cursor
      router.refresh();
    };
    window.addEventListener("focus", again);
    document.addEventListener("visibilitychange", again);
    return () => { window.removeEventListener("focus", again); document.removeEventListener("visibilitychange", again); };
  }, [router]);

  return null;
}

function Ask() {
  const box = useRef(null);
  const reply = useRef(null);
  const [{ text, yes }, setAsked] = useState({ text: "", yes: "" });

  useEffect(() => {
    space.ask = (text, yes) => new Promise((resolve) => {
      reply.current = resolve;
      setAsked({ text, yes });
      box.current.returnValue = "";
      box.current.showModal();
    });
    return () => { delete space.ask; };
  }, []);

  const end = text.indexOf("?") + 1;
  return (
    <dialog ref={box} className="g-ask" aria-labelledby="g-ask" onClose={() => reply.current?.(box.current.returnValue === "oui")} onClick={(e) => e.target === box.current && box.current.close()}>
      <form method="dialog">
        <h2 id="g-ask">{text.slice(0, end)}</h2>
        {text.length > end && <p>{text.slice(end).trim()}</p>}
        <div><button className="g-chip">Retour</button><button className="btn g-btn" value="oui">{yes}</button></div>
      </form>
    </dialog>
  );
}

function Toast() {
  const [note, setNote] = useState(null);

  useEffect(() => {
    let timer;
    space.say = (text, undo) => {
      clearTimeout(timer);
      setNote(text ? { text, undo, id: Date.now() } : null);
      timer = setTimeout(() => setNote((n) => n && { ...n, out: true }), (undo ? 6000 : 2600) + text.length * 35); // the time to read it
    };
    return () => { clearTimeout(timer); delete space.say; };
  }, []);

  return (
    <div className="g-toasts" role="status">
      {note && <p key={note.id} className={note.out ? "g-toast is-out" : "g-toast"} onAnimationEnd={() => note.out && setNote(null)}>{note.text}{note.undo && <button type="button" className="g-undo" onClick={() => { setNote(null); note.undo(); }}>Annuler</button>}</p>}
    </div>
  );
}

function Progress() {
  const path = usePathname();
  const query = useSearchParams().toString();
  const [on, setOn] = useState(false);

  useEffect(() => setOn(false), [path, query]);

  useEffect(() => {
    let timer;
    space.going = (on = true) => {
      clearTimeout(timer);
      setOn(on);
      timer = setTimeout(() => setOn(false), 15000);
    };
    const click = (e) => {
      const next = opening(e);
      if (next?.pathname.startsWith("/gestion") && !next.a.matches(".btn")) space.going(); // a button has its own ring
    };
    document.addEventListener("click", click, true);
    return () => { clearTimeout(timer); delete space.going; document.removeEventListener("click", click, true); };
  }, []);

  return on && <i className="g-going" aria-hidden="true" />;
}

// A row does what its link or its tick does. The link stays there for the keyboard and for screen readers.
function openRow(e) {
  const row = e.target.closest?.(".g-table tbody tr");
  if (!row || e.target.closest("a, button, input, label, select, summary") || String(window.getSelection())) return;
  const tick = row.querySelector('input[type="checkbox"]');
  const link = row.querySelector("a");
  if (tick) tick.click();
  else if (link && (e.ctrlKey || e.metaKey)) window.open(link.href, "_blank");
  else link?.click();
}

export default function Live() {
  useEffect(() => {
    document.addEventListener("click", openRow);
    return () => document.removeEventListener("click", openRow);
  }, []);
  return <><Unsaved /><Progress /><Toast /><Ask /></>; // Unsaved first: it stops the click before the others see it
}
