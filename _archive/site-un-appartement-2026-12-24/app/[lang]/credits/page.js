import CreditsPage from "@/components/pages/CreditsPage";
import { pageMeta } from "@/lib/meta";

export async function generateMetadata({ params }) {
  const { lang } = await params;
  return pageMeta(lang, "credits");
}

export default async function Page({ params }) {
  const { lang } = await params;
  return <CreditsPage lang={lang} />;
}
