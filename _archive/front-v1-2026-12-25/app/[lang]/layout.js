import { notFound } from "next/navigation";
import Document from "@/components/Document";
import { otherLangs } from "@/lib/routes";

export { viewport } from "@/lib/meta";
export const dynamic = "force-dynamic";

export default async function LangLayout({ children, params }) {
  const { lang } = await params;
  if (!otherLangs.includes(lang)) notFound();
  return <Document lang={lang}>{children}</Document>;
}
