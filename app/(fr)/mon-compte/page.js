import { MyAccountPage } from "@/components/pages/AccountPages";
import { privateMeta } from "@/lib/meta";
import { langOf } from "@/lib/routes";

export const generateMetadata = async ({ params }) => privateMeta(await langOf(params), "account");

export default async function Page({ params }) {
  return <MyAccountPage lang={await langOf(params)} />;
}
