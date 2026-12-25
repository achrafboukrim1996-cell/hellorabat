import CreditsPage from "@/components/pages/CreditsPage";
import { pageMeta } from "@/lib/meta";
import { langOf } from "@/lib/routes";

export const generateMetadata = async ({ params }) => pageMeta(await langOf(params), "credits");

export default async function Page({ params }) {
  return <CreditsPage lang={await langOf(params)} />;
}
