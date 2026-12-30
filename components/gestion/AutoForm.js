"use client";
import Form from "next/form";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";
import { going } from "./Live";

// Filters that apply as soon as a value changes, without loading the whole page again
export default function AutoForm({ className, children }) {
  const form = useRef(null);
  const path = usePathname();
  const query = useSearchParams().toString();

  // The lists follow the address too: the back button of the browser, or a link that filters
  useEffect(() => {
    const asked = new URLSearchParams(query);
    for (const list of form.current.querySelectorAll("select")) {
      list.value = asked.get(list.name) ?? "";
      if (list.selectedIndex < 0) list.selectedIndex = 0;
    }
  }, [query]);

  function apply(e) {
    going();
    e.currentTarget.requestSubmit();
  }
  return <Form ref={form} action={path} scroll={false} className={className} onChange={apply}>{children}</Form>;
}
