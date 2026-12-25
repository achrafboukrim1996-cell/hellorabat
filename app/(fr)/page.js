import HomePage from "@/components/pages/HomePage";
import { pageMeta } from "@/lib/meta";
import { langOf } from "@/lib/routes";

export const generateMetadata = async ({ params }) => pageMeta(await langOf(params), "home");

export default async function Page({ params }) {
  return <HomePage lang={await langOf(params)} />;
}
