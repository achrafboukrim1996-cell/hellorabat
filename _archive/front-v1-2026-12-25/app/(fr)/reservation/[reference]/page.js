import DonePage from "@/components/pages/DonePage";
import { privateMeta } from "@/lib/meta";
import { langOf } from "@/lib/routes";

export const generateMetadata = async ({ params }) => privateMeta(await langOf(params), "done");

export default async function Page({ params, searchParams }) {
  return <DonePage lang={await langOf(params)} reference={(await params).reference} secret={(await searchParams).cle} />;
}
