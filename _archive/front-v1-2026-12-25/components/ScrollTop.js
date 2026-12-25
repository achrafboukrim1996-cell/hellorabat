"use client";
import { useEffect } from "react";

// After a form is sent the browser keeps its place, far below the title of the page that follows
export default function ScrollTop() {
  useEffect(() => window.scrollTo({ top: 0, behavior: "instant" }), []);
  return null;
}
