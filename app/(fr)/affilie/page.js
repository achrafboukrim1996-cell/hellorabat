import { AffiliatePage } from "@/components/pages/AffiliatePages";
import { privateMeta } from "@/lib/meta";
import { langOf } from "@/lib/routes";

export const generateMetadata = async ({ params }) => privateMeta(await langOf(params), "affiliateSpace");

export default async function Page({ params, searchParams }) {
  return <AffiliatePage lang={await langOf(params)} search={await searchParams} />;
}
