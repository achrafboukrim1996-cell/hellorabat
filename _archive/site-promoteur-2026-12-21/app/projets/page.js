import ProjectCard from "@/components/ProjectCard";
import { projects, TYPES } from "@/lib/data";

export const metadata = { title: "Nos projets - HelloRabat" };

export default function Projets() {
  return (
    <div className="page-top">
      <div className="container intro-head">
        <h1>Nos projets</h1>
        <p>Villas, appartements et lots de terrain : découvrez nos programmes à Rabat et dans sa région.</p>
      </div>
      {TYPES.map((t) => (
        <section className="section" key={t} style={{ paddingTop: 60 }}>
          <div className="sec-head">
            <div className="container"><h2 className="sec-title">{t === "Lots" ? "Lots de terrains" : t + "s"}</h2></div>
          </div>
          <div className="container grid-projects" style={{ paddingTop: 30 }}>
            {projects.filter((p) => p.type === t).map((p) => <ProjectCard key={p.slug} p={p} />)}
          </div>
        </section>
      ))}
    </div>
  );
}
