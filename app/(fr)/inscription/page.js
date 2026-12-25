import { SignUpPage } from "@/components/pages/AccountPages";
import { privateMeta } from "@/lib/meta";
import { langOf } from "@/lib/routes";

export const generateMetadata = async ({ params }) => privateMeta(await langOf(params), "signup");

export default async function Page({ params }) {
  return <SignUpPage lang={await langOf(params)} />;
}
