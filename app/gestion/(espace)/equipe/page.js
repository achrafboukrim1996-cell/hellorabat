import Link from "next/link";
import ButtonLink from "@/components/ButtonLink";
import { Head, Tag } from "@/components/gestion/ui";
import { requireUser, roles } from "@/lib/server/auth";
import { all } from "@/lib/server/db";

export const metadata = { title: "Équipe" };

export default async function Page() {
  await requireUser("team");
  const people = await all("SELECT id, name, email, phone, role, active FROM users WHERE role <> 'courtier' ORDER BY active DESC, name");
  return (
    <>
      <Head title="Équipe"><ButtonLink className="btn g-btn" href="/gestion/equipe/nouveau">Ajouter une personne</ButtonLink></Head>
      <div className="g-table is-stack">
        <table>
          <thead><tr><th>Nom</th><th>Rôle</th><th>E-mail</th><th>Téléphone</th></tr></thead>
          <tbody>
            {people.map((p) => (
              <tr key={p.id} className={p.active ? "" : "is-off"}>
                <td className="is-main"><Link href={`/gestion/equipe/${p.id}`}>{p.name}</Link>{!p.active && <Tag tone="off">Accès coupé</Tag>}</td>
                <td className="is-end">{roles[p.role]}</td>
                <td>{p.email ?? "Sans accès"}</td>
                <td>{p.phone}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <dl className="g-list">
        <div><dt>Administrateur</dt><dd>Tout : appartements, prix, réservations, commissions, équipe, réglages.</dd></div>
        <div><dt>Commercial</dt><dd>Ses réservations et ses commissions, le planning sans les noms des autres clients, les messages.</dd></div>
        <div><dt>Accueil / ménage</dt><dd>Les tâches du jour, les arrivées et départs, le planning.</dd></div>
        <div><dt>Affilié</dt><dd>N’entre pas dans la gestion : il a son propre espace. Tout est dans <Link className="g-link" href="/gestion/affilies">Affiliés</Link>.</dd></div>
      </dl>
    </>
  );
}
