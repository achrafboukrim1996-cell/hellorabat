import { PasswordPage } from "@/components/pages/AccountPages";
import { privateMeta } from "@/lib/meta";
import { langOf } from "@/lib/routes";

export const generateMetadata = async ({ params }) => privateMeta(await langOf(params), "password");

export default async function Page({ params, searchParams }) {
  return <PasswordPage lang={await langOf(params)} secret={(await searchParams).jeton} />;
}
