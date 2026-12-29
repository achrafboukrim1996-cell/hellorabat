import { TermsPage } from "@/components/pages/AffiliatePages";
import { pageMeta } from "@/lib/meta";
import { langOf } from "@/lib/routes";

export const generateMetadata = async ({ params }) => pageMeta(await langOf(params), "affiliateTerms");

export default async function Page({ params }) {
  return <TermsPage lang={await langOf(params)} />;
}
