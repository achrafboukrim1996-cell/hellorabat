import ApartmentPage from "@/components/pages/ApartmentPage";
import { pageMeta } from "@/lib/meta";

export async function generateMetadata({ params }) {
  const { lang } = await params;
  return pageMeta(lang, "apartment");
}

export default async function Page({ params }) {
  const { lang } = await params;
  return <ApartmentPage lang={lang} />;
}
