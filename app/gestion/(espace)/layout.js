import Link from "next/link";
import { logout } from "@/app/gestion/actions";
import Logo from "@/components/Logo";
import Nav from "@/components/gestion/Nav";
import { waitingAffiliates } from "@/lib/server/affiliates";
import { can, requireUser, roles } from "@/lib/server/auth";
import { get } from "@/lib/server/db";

const sections = [
  ["bookings", "/gestion/reservations", "Réservations"],
  ["planning", "/gestion/planning", "Planning"],
  ["tasks", "/gestion/taches", "Tâches"],
  ["apartments", "/gestion/appartements", "Appartements"],
  ["commissions", "/gestion/commissions", "Commissions"],
  ["affiliates", "/gestion/affilies", "Affiliés"],
  ["messages", "/gestion/messages", "Messages"],
  ["team", "/gestion/equipe", "Équipe"],
  ["history", "/gestion/historique", "Historique"],
  ["settings", "/gestion/reglages", "Réglages"],
];

// The menu only shows what the role can open. The pages check again by themselves.
export default async function Layout({ children }) {
  const user = await requireUser();
  // What waits for an answer, shown as a number next to the section
  const counts = {
    messages: can(user, "messages") ? (await get("SELECT COUNT(*) AS n FROM messages WHERE read_at IS NULL")).n : 0,
    affiliates: can(user, "affiliates") ? await waitingAffiliates() : 0,
  };
  const items = [
    { href: "/gestion", label: "Accueil" },
    ...sections.filter(([section]) => can(user, section)).map(([section, href, label]) => ({ href, label, count: counts[section] ?? 0 })),
  ];

  return (
    <div className="g-shell">
      <header className="g-side">
        <Link href="/gestion" aria-label="HelloRabat, accueil de la gestion"><Logo /></Link>
        <Nav items={items}>
          <div className="g-me">
            <p><strong>{user.name}</strong><span>{roles[user.role]}</span></p>
            <Link href="/gestion/aide">Aide</Link>
            <Link href="/gestion/compte">Mon compte</Link>
            <a href="/" target="_blank">Voir le site</a>
            <form action={logout}><button>Se déconnecter</button></form>
          </div>
        </Nav>
      </header>
      <main className="g-main">{children}</main>
    </div>
  );
}
