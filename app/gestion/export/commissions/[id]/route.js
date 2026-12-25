import { can, requireUser } from "@/lib/server/auth";
import { get } from "@/lib/server/db";
import { statementCsv } from "@/lib/server/statement";

export async function GET(_, { params }) {
  const user = await requireUser("commissions");
  const id = Number((await params).id) || 0;
  if (id !== user.id && !can(user, "payouts")) return new Response("Accès refusé", { status: 403 });
  const person = await get("SELECT id, name FROM users WHERE id = ?", id);
  return person ? statementCsv(person) : new Response("Introuvable", { status: 404 });
}
