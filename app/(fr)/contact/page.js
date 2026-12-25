import ContactPage from "@/components/pages/ContactPage";
import { pageMeta } from "@/lib/meta";
import { langOf } from "@/lib/routes";

export const generateMetadata = async ({ params }) => pageMeta(await langOf(params), "contact");

export default async function Page({ params, searchParams }) {
  return <ContactPage lang={await langOf(params)} search={await searchParams} />;
}
