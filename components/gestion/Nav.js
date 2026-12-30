"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Close, Menu } from "@/components/Icons";
import Icon from "./Icon";

// A column on computers, a button that opens the whole menu on phones. `first` starts a new group.
export default function Nav({ items, children }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [chosen, setChosen] = useState(null); // lit at the click, before the page is there
  const current = (href) => (href === "/gestion" ? path === href : path.startsWith(href));
  const waiting = items.reduce((n, it) => n + (it.count ?? 0), 0);

  useEffect(() => {
    setOpen(false);
    setChosen(null);
  }, [path]);

  function choose(e, href) {
    if (e.ctrlKey || e.metaKey || e.shiftKey) return; // in another tab: this page stays
    setOpen(false);
    setChosen(href);
  }

  return (
    <>
      <button type="button" className="g-menu" aria-expanded={open} aria-controls="g-panel" onClick={() => setOpen(!open)}>{!open && waiting > 0 && <b>{waiting}</b>}{open ? "Fermer" : "Menu"}{open ? <Close /> : <Menu />}</button>
      <div id="g-panel" className={open ? "g-panel is-open" : "g-panel"}>
        <nav aria-label="Menu">
          <ul className="g-nav">
            {items.map((it) => (
              <li key={it.href} className={it.first ? "is-first" : undefined}>
                <Link href={it.href} onClick={(e) => choose(e, it.href)} className={(chosen ? chosen === it.href : current(it.href)) ? "is-on" : undefined} aria-current={current(it.href) ? "page" : undefined}><Icon name={it.icon} />{it.label}{it.count > 0 && <b>{it.count}</b>}</Link>
              </li>
            ))}
          </ul>
        </nav>
        {children}
      </div>
    </>
  );
}
