"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

// A column on computers, a button that opens the whole menu on phones
export default function Nav({ items, children }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const current = (href) => (href === "/gestion" ? path === href : path.startsWith(href));
  const waiting = items.reduce((n, it) => n + (it.count ?? 0), 0);

  useEffect(() => setOpen(false), [path]);

  return (
    <>
      <button type="button" className="g-menu" aria-expanded={open} aria-controls="g-panel" onClick={() => setOpen(!open)}>{open ? "Fermer" : "Menu"}{!open && waiting > 0 && <b>{waiting}</b>}</button>
      <div id="g-panel" className={open ? "g-panel is-open" : "g-panel"}>
        <nav aria-label="Menu">
          <ul className="g-nav">
            {items.map((it) => (
              <li key={it.href}><Link href={it.href} onClick={() => setOpen(false)} aria-current={current(it.href) ? "page" : undefined}>{it.label}{it.count > 0 && <b>{it.count}</b>}</Link></li>
            ))}
          </ul>
        </nav>
        {children}
      </div>
    </>
  );
}
