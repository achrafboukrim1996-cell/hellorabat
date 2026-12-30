import Link from "next/link";
import { notFound } from "next/navigation";
import CommissionSheet from "@/components/gestion/CommissionSheet";
import { Head } from "@/components/gestion/ui";
import { getAffiliate } from "@/lib/server/affiliates";
import { requireUser } from "@/lib/server/auth";
import { get } from "@/lib/server/db";

export const metadata = { title: "Relevé de commissions" };

export default async function Page({ params }) {
  await requireUser("payouts");
  const person = await get("SELECT id, name, role FROM users WHERE id = ? AND code IS NOT NULL AND (role IN ('commercial', 'courtier') OR id IN (SELECT user_id FROM commissions))", Number((await params).id) || 0);
  if (!person) notFound();
  const removed = person.role === "courtier" && !(await getAffiliate(person.id));
  return (
    <>
      <Head title={person.name} back={{ href: "/gestion/commissions", label: "Commissions" }}>
        {!removed && <Link className="g-link" href={`/gestion/${person.role === "courtier" ? "affilies" : "equipe"}/${person.id}`}>Sa fiche</Link>}
        <a className="g-link" href={`/gestion/export/commissions/${person.id}?format=pdf`}>Relevé PDF</a>
        <a className="g-link" href={`/gestion/export/commissions/${person.id}`}>Exporter pour Excel</a>
      </Head>
      <CommissionSheet personId={person.id} admin />
    </>
  );
}
