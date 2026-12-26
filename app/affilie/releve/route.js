import { requireAffiliate } from "@/lib/server/auth";
import { statement } from "@/lib/server/statement";

// Always the statement of the person who asks: there is no number in the address to change
export const GET = async (request) => statement(await requireAffiliate(), Object.fromEntries(request.nextUrl.searchParams));
