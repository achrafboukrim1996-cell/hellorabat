import { ConfirmPage } from "@/components/pages/AccountPages";
import { privateMeta } from "@/lib/meta";
import { langOf } from "@/lib/routes";

export const generateMetadata = async ({ params }) => privateMeta(await langOf(params), "confirm");

export default async function Page({ params, searchParams }) {
  return <ConfirmPage lang={await langOf(params)} secret={(await searchParams).jeton} />;
}
