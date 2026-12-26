import { can, requireUser } from "@/lib/server/auth";
import { get } from "@/lib/server/db";
import { statement } from "@/lib/server/statement";

export async function GET(request, { params }) {
  const user = await requireUser("commissions");
  const id = Number((await params).id) || 0;
  if (id !== user.id && !can(user, "payouts")) return new Response("Accès refusé", { status: 403 });
  const person = await get("SELECT id, name, code FROM users WHERE id = ? AND code IS NOT NULL", id);
  return person ? statement(person, Object.fromEntries(request.nextUrl.searchParams)) : new Response("Introuvable", { status: 404 });
}
