"use client";
import { useState } from "react";

// Phones offer to send the link to oneself, computers copy it
export default function SaveLink({ label, done, title, className = "btn" }) {
  const [saved, setSaved] = useState(false);
  async function save() {
    const url = window.location.href;
    try {
      if (navigator.share && window.matchMedia("(pointer: coarse)").matches) return await navigator.share({ title, url });
      await navigator.clipboard.writeText(url);
      setSaved(true);
      setTimeout(() => setSaved(false), 2500);
    } catch (error) {
      if (error.name !== "AbortError") window.prompt(label, url);
    }
  }
  return <button type="button" className={className} onClick={save}><span role="status">{saved ? done : label}</span></button>;
}
