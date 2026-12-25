import HomePage from "@/components/pages/HomePage";
import { pageMeta } from "@/lib/meta";

export async function generateMetadata({ params }) {
  const { lang } = await params;
  return pageMeta(lang, "home");
}

export default async function Page({ params }) {
  const { lang } = await params;
  return <HomePage lang={lang} />;
}
