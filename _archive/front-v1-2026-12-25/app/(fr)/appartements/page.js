import CatalogPage from "@/components/pages/CatalogPage";
import { pageMeta } from "@/lib/meta";
import { langOf } from "@/lib/routes";

export const generateMetadata = async ({ params }) => pageMeta(await langOf(params), "apartments");

export default async function Page({ params, searchParams }) {
  return <CatalogPage lang={await langOf(params)} search={await searchParams} />;
}
