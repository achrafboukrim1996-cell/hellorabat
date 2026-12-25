"use client";
import Link from "next/link";
import { useState } from "react";
import Carousel from "./Carousel";
import ProjectCard from "./ProjectCard";
import { TYPES } from "@/lib/data";

export default function ProjectsSection({ items }) {
  const [f, setF] = useState(null);
  const list = items.filter((p) => !f || p.type === f);
  return (
    <section className="section">
      <div className="sec-head">
        <div className="container">
          <h2 className="sec-title">Nos projets</h2>
          <div className="chips">
            {TYPES.map((t) => (
              <button key={t} className={`chip label ${f === t ? "active" : ""}`} onClick={() => setF(f === t ? null : t)}>{t}</button>
            ))}
          </div>
          <Link href="/projets" className="link-under label">Tous nos projets</Link>
        </div>
      </div>
      <Carousel resetKey={f}>
        {list.map((p) => <ProjectCard key={p.slug} p={p} />)}
      </Carousel>
    </section>
  );
}
