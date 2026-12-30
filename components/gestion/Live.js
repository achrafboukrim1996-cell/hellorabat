"use client";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

// What belongs to the whole space, once on the page: the question before an action, the answer after it, the line that
// shows the next page is on its way, and the rows of the tables, which open wherever they are pressed.
const space = {};

export const say = (text) => space.say?.(text);
export const going = () => space.going?.();
// `text` starts with the question, what follows explains it. `yes` is the word on the button.
export const confirmFirst = (text, yes) => (space.ask ? space.ask(text, yes) : Promise.resolve(window.confirm(text)));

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
    space.say = (text) => {
      clearTimeout(timer);
      setNote({ text, id: Date.now() });
      timer = setTimeout(() => setNote((n) => n && { ...n, out: true }), 2600 + text.length * 35); // the time to read it
    };
    return () => { clearTimeout(timer); delete space.say; };
  }, []);

  return (
    <div className="g-toasts" role="status">
      {note && <p key={note.id} className={note.out ? "g-toast is-out" : "g-toast"} onAnimationEnd={() => note.out && setNote(null)}>{note.text}</p>}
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
    space.going = () => {
      clearTimeout(timer);
      setOn(true);
      timer = setTimeout(() => setOn(false), 15000);
    };
    const click = (e) => {
      const a = e.target.closest?.("a[href]");
      if (!a || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || a.target === "_blank" || a.matches(".btn")) return; // a button has its own ring
      const { origin, pathname, search } = new URL(a.href);
      if (origin !== location.origin || !pathname.startsWith("/gestion") || pathname.startsWith("/gestion/export")) return;
      if (pathname + search !== location.pathname + location.search) space.going();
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
  return <><Progress /><Toast /><Ask /></>;
}
