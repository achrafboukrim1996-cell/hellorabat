import Image from "next/image";
import Link from "next/link";
import { moveApartment, savePrice } from "@/app/gestion/actions";
import ButtonLink from "@/components/ButtonLink";
import ActionForm from "@/components/gestion/ActionForm";
import { Empty, Head, Tag } from "@/components/gestion/ui";
import { placeOf } from "@/lib/facts";
import { listApartments } from "@/lib/server/apartments";
import { requireUser } from "@/lib/server/auth";

export const metadata = { title: "Appartements" };

const states = { online: ["En ligne", "good"], draft: ["Pas encore en ligne", "warn"], archived: ["Archivé", "off"] };

export default async function Page() {
  await requireUser("apartments");
  const apartments = await listApartments();

  return (
    <>
      <Head title="Appartements"><ButtonLink className="btn g-btn" href="/gestion/appartements/nouveau">Ajouter un appartement</ButtonLink></Head>
      {apartments.length === 0 && <Empty>Aucun appartement.</Empty>}
      <ul className="g-flats">
        {apartments.map((a, i) => (
          <li key={a.id}>
            <Link href={`/gestion/appartements/${a.id}`} className="g-photo" tabIndex={-1} aria-hidden="true">{a.photos[0] && <Image src={a.photos[0].src} alt="" fill sizes="200px" />}</Link>
            <div>
              <p><Link href={`/gestion/appartements/${a.id}`}><strong>{a.name}</strong></Link> <Tag tone={states[a.status][1]}>{states[a.status][0]}</Tag></p>
              <p className="g-soft">{placeOf(a)}, {a.capacity} pers., {a.photos.length} photo{a.photos.length > 1 && "s"}</p>
              <ActionForm action={savePrice.bind(null, a.id)} className="g-price">
                <label><span className="g-hidden">{a.name}, prix par nuit</span><input key={a.price} name="price" inputMode="numeric" defaultValue={a.price ?? ""} placeholder="Prix" /> DH la nuit</label>
                <button className="btn g-btn is-small" aria-label={`OK, enregistrer le prix de ${a.name}`}>OK</button>
              </ActionForm>
            </div>
            <div className="g-row">
              {i > 0 && a.status !== "archived" && <ActionForm action={moveApartment.bind(null, a.id)}><button className="g-link" aria-label={`Monter ${a.name} dans la liste`}>↑ Monter</button></ActionForm>}
              <Link className="g-link" href={`/gestion/appartements/${a.id}?onglet=prix`}>Week-end et saisons</Link>
              <Link className="g-link" href={`/gestion/appartements/${a.id}?onglet=photos`}>Photos</Link>
              <Link className="g-link" href={`/gestion/appartements/${a.id}?onglet=dates`}>Dates</Link>
            </div>
          </li>
        ))}
      </ul>
      <p className="g-note">Les six premiers appartements en ligne sont ceux de la page d’accueil.</p>
    </>
  );
}
