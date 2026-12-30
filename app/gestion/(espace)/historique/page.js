import Link from "next/link";
import Icon from "@/components/gestion/Icon";
import { Empty, Head, moment, plainDay } from "@/components/gestion/ui";
import { requireUser } from "@/lib/server/auth";
import { all } from "@/lib/server/db";

export const metadata = { title: "Historique" };

const SIZE = 100;
const readable = (action) => action.replace(/\b20\d\d-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])\b/g, plainDay);

export default async function Page({ searchParams }) {
  await requireUser("history");
  const page = Math.min(10000, Math.max(1, Math.trunc(Number((await searchParams).page)) || 1));
  const rows = await all("SELECT * FROM history ORDER BY id DESC LIMIT ? OFFSET ?", SIZE + 1, (page - 1) * SIZE);
  return (
    <>
      <Head title="Historique" />
      {rows.length === 0 ? <Empty icon="history">Rien pour l’instant.</Empty> : (
        <div className="g-table is-stack">
          <table>
            <thead><tr><th>Date</th><th>Qui</th><th>Action</th></tr></thead>
            <tbody>{rows.slice(0, SIZE).map((h) => <tr key={h.id}><td>{moment(h.at)}</td><td>{h.user_name}</td><td className="is-text is-main">{readable(h.action)}</td></tr>)}</tbody>
          </table>
        </div>
      )}
      <p className="g-pages">
        {page > 1 && <Link className="g-chip" href={`?page=${page - 1}`}><Icon name="back" />Plus récent</Link>}
        {rows.length > SIZE && <Link className="g-chip" href={`?page=${page + 1}`}>Plus ancien<Icon name="next" /></Link>}
      </p>
    </>
  );
}
