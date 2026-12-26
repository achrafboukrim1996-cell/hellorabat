import Link from "next/link";

const tabs = [["", "Personnes"], ["/classement", "Classement"], ["/taux", "Taux"], ["/journal", "Journal"]];

export default function CommissionTabs({ current }) {
  return <nav className="g-tabs" aria-label="Commissions">{tabs.map(([path, label]) => <Link key={path} href={`/gestion/commissions${path}`} aria-current={path === current ? "page" : undefined}>{label}</Link>)}</nav>;
}
