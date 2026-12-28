import PrivacyPage from "@/components/pages/PrivacyPage";
import { pageMeta } from "@/lib/meta";
import { langOf } from "@/lib/routes";

export const generateMetadata = async ({ params }) => pageMeta(await langOf(params), "privacy");

export default async function Page({ params }) {
  return <PrivacyPage lang={await langOf(params)} />;
}
