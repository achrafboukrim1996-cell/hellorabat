import ContactPage from "@/components/pages/ContactPage";
import { pageMeta } from "@/lib/meta";

export async function generateMetadata({ params }) {
  const { lang } = await params;
  return pageMeta(lang, "contact");
}

export default async function Page({ params }) {
  const { lang } = await params;
  return <ContactPage lang={lang} />;
}
