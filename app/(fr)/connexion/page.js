import { LoginPage } from "@/components/pages/AccountPages";
import { privateMeta } from "@/lib/meta";
import { langOf } from "@/lib/routes";

export const generateMetadata = async ({ params }) => privateMeta(await langOf(params), "login");

export default async function Page({ params, searchParams }) {
  return <LoginPage lang={await langOf(params)} team={(await searchParams).espace === "equipe"} />;
}
