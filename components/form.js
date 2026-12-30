"use client";
import { unstable_rethrow } from "next/navigation";
import { startTransition, useActionState, useLayoutEffect, useRef, useState } from "react";
import { Eye, EyeOff } from "./Icons";

// Sends a public form and follows the answer of the server. `find` names the field an answer is about:
// that field takes the focus, and the message under it goes away as soon as somebody edits it.
export function useForm(action, find) {
  const [state, run, pending] = useActionState(async (before, data) => {
    try {
      return await action(before, data);
    } catch (error) {
      unstable_rethrow(error); // a redirection
      return "offline"; // what was typed stays
    }
  }, null);
  const [wrong, setWrong] = useState("");
  const [edited, setEdited] = useState(false);
  const form = useRef(null);

  useLayoutEffect(() => {
    if (pending || !state) return;
    const name = find(state, form.current) ?? "";
    setWrong(name);
    if (name) form.current?.elements[name]?.focus();
  }, [pending, state, find]);

  function onSubmit(e) {
    e.preventDefault();
    if (pending) return;
    const data = new FormData(e.currentTarget);
    data.set("temps", Math.round(performance.now())); // since the site was opened: a robot has no time to spare
    setEdited(false);
    startTransition(() => run(data));
  }

  const onInput = (e) => {
    if (wrong && e.target.name === wrong) setEdited(true);
  };
  const answer = pending || edited ? null : state;
  return { answer, wrong: answer ? wrong : "", pending, run, form, props: { ref: form, className: "contact-form", onSubmit, onInput, noValidate: true } };
}

// Left empty by people, filled in by robots
export const Trap = () => <input className="trap" name="website" tabIndex={-1} autoComplete="off" aria-hidden="true" />;

// `error` is the message to show under the field, with the id `errorId`; `show` names the button that reveals a password
export function BoxField({ label, half, area, show, error, errorId, ...props }) {
  const [shown, setShown] = useState(false);
  const Tag = area ? "textarea" : "input";
  return (
    <div className={half ? "box-field" : "box-field is-full"}>
      <label className="box">
        <span>{label}</span>
        <Tag {...props} type={shown ? "text" : props.type} aria-invalid={Boolean(error) || undefined} aria-describedby={error ? errorId : undefined} />
      </label>
      {show && <button type="button" className="box-eye" aria-pressed={shown} aria-label={show} title={show} onClick={() => setShown(!shown)}>{shown ? <EyeOff /> : <Eye />}</button>}
      {error && <p className="contact-status is-error" id={errorId} role="alert">{error}</p>}
    </div>
  );
}

// While the answer is on its way, a turning ring takes the place of the words
export function Submit({ pending, sending, className = "btn", children, ...props }) {
  return (
    <button {...props} className={pending ? `${className} is-busy` : className} aria-disabled={pending || undefined}>
      {children}
      {pending && sending && <span className="sr-only"> {sending}</span>}
    </button>
  );
}
