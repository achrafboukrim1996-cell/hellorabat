"use client";
import { useState } from "react";

export default function CopyButton({ text, label = "Copier" }) {
  const [done, setDone] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      setTimeout(() => setDone(false), 2000);
    } catch {
      window.prompt("Copiez ce texte :", text);
    }
  }
  return <button type="button" className="g-link" onClick={copy}>{done ? "Copié" : label}</button>;
}
