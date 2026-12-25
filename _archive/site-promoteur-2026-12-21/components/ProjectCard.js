import Link from "next/link";
import { BANDS } from "@/lib/data";
import { Mark } from "./Icons";

export default function ProjectCard({ p }) {
  const b = BANDS[p.band] || BANDS.blue;
  return (
    <Link href={`/projets/${p.slug}`} className="pcard">
      <div className="img">
        <img src={p.image} alt={p.name} loading="lazy" />
        <span className="pill-tag label">{p.type}</span>
      </div>
      <div className="band" style={{ background: b.bg, color: b.fg }}>
        <div>
          <h3>{p.name}</h3>
          {p.surface && <small>{p.surface}</small>}
        </div>
        <div className="city">
          <Mark />
          <span className="label" style={{ fontSize: ".6rem" }}>{p.city}</span>
        </div>
      </div>
    </Link>
  );
}
