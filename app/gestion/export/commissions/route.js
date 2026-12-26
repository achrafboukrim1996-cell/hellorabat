import { requireUser } from "@/lib/server/auth";
import { journalFile } from "@/lib/server/journal";
import { allCommissions, rankingFile } from "@/lib/server/statement";

const files = new Map([["classement", rankingFile], ["journal", journalFile]]);

export async function GET(request) {
  await requireUser("payouts");
  const query = Object.fromEntries(request.nextUrl.searchParams);
  return (files.get(query.vue) ?? allCommissions)(query);
}
