import { notFound } from "next/navigation";
import ContactForm from "@/components/ContactForm";
import ProjectCard from "@/components/ProjectCard";
import Carousel from "@/components/Carousel";
import { projects } from "@/lib/data";

export function generateStaticParams() {
  return projects.map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }) {
  const { slug } = await params;
  const p = projects.find((x) => x.slug === slug);
  return { title: p ? `${p.name} - HelloRabat` : "Projet - HelloRabat" };
}

export default async function Projet({ params }) {
  const { slug } = await params;
  const p = projects.find((x) => x.slug === slug);
  if (!p) notFound();
  const others = projects.filter((x) => x.slug !== p.slug);
  return (
    <>
      <div className="p-hero">
        <img src={p.image} alt={p.name} />
        <div className="container">
          <span className="pill-tag label">{p.type}</span>
          <h1>{p.name}</h1>
          <p>{p.city}, Rabat</p>
        </div>
      </div>

      <div className="container">
        <div className="facts">
          <div className="fact"><small>Prix</small><b>{p.price ? `À partir de ${p.price} ${p.priceUnit}` : "Nous consulter"}</b></div>
          <div className="fact"><small>Surface</small><b>{p.surface}</b></div>
          <div className="fact"><small>Type</small><b>{p.type}</b></div>
          <div className="fact"><small>Localisation</small><b>{p.city}</b></div>
        </div>

        <div className="two-col">
          <div className="prose">
            <h2>Le projet</h2>
            <p>{p.desc}</p>
            <ul className="feat-list">{p.features.map((f) => <li key={f}>{f}</li>)}</ul>
          </div>
          <ContactForm project={p.name} />
        </div>

        {p.gallery.length > 1 && (
          <div className="gallery">{p.gallery.map((g) => <img key={g} src={g} alt="" loading="lazy" />)}</div>
        )}
      </div>

      <section className="section">
        <div className="sec-head"><div className="container"><h2 className="sec-title">Découvrez aussi</h2></div></div>
        <Carousel>{others.map((o) => <ProjectCard key={o.slug} p={o} />)}</Carousel>
      </section>
    </>
  );
}
