import CheckoutPage from "@/components/pages/CheckoutPage";
import { privateMeta } from "@/lib/meta";
import { langOf } from "@/lib/routes";

export const generateMetadata = async ({ params }) => privateMeta(await langOf(params), "checkout");

export default async function Page({ params, searchParams }) {
  return <CheckoutPage lang={await langOf(params)} slug={(await params).slug} search={await searchParams} />;
}
