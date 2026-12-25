import { JoinPage } from "@/components/pages/AffiliatePages";
import { pageMeta } from "@/lib/meta";
import { langOf } from "@/lib/routes";

export const generateMetadata = async ({ params }) => pageMeta(await langOf(params), "affiliate");

export default async function Page({ params }) {
  return <JoinPage lang={await langOf(params)} />;
}
