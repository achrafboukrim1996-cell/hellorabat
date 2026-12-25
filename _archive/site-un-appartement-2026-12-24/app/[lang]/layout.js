import Document from "@/components/Document";
import { otherLangs } from "@/lib/routes";

export { viewport } from "@/lib/meta";
export const dynamicParams = false;
export const generateStaticParams = () => otherLangs.map((lang) => ({ lang }));

export default async function LangLayout({ children, params }) {
  const { lang } = await params;
  return <Document lang={lang}>{children}</Document>;
}
