import Document from "@/components/Document";

export { viewport } from "@/lib/meta";
export const dynamic = "force-dynamic"; // apartments and prices come from the database

export default function FrenchLayout({ children }) {
  return <Document lang="fr">{children}</Document>;
}
