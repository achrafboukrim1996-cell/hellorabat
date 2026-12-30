"use client";
import { useEffect, useRef, useState } from "react";
import "./copy.css";

// Two sheets that become a tick once the text is copied
export function CopyButton({ text, label = "Copier", copied = "Copié", className = "copy-btn" }) {
  const [done, setDone] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setDone(false), 2000);
    } catch {
      window.prompt(label, text);
    }
  }
  return (
    <button type="button" className={className} onClick={copy}>
      <svg className={done ? "copy-icon is-done" : "copy-icon"} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.500" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={done ? "M4.500 10.500l3.600 3.500 7.400-8" : "M7.500 7.500h8.500v8.500H7.500zM12.500 7.500V4H4v8.500h3.500"} />
      </svg>
      <span role="status">{done ? copied : label}</span>
    </button>
  );
}

// A text to copy, on one line, with its button at the end. `show` is what is written, when it differs from what is copied: an address is read without its https.
export default function CopyField({ text, show, label, copied }) {
  return <span className="copy"><code dir="ltr" title={show ?? text}>{show ?? text.replace(/^https?:\/\//, "")}</code><CopyButton text={text} label={label} copied={copied} /></span>;
}
