import Document from "@/components/Document";

export { viewport } from "@/lib/meta";

export default function FrenchLayout({ children }) {
  return <Document lang="fr">{children}</Document>;
}
