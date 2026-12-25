import ServicesPage from "@/components/pages/ServicesPage";
import { pageMeta } from "@/lib/meta";
import { langOf } from "@/lib/routes";

export const generateMetadata = async ({ params }) => pageMeta(await langOf(params), "services");

export default async function Page({ params }) {
  return <ServicesPage lang={await langOf(params)} />;
}
