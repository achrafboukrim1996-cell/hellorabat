import { sans } from "@/lib/fonts";
import "./gestion.css";

export { viewport } from "@/lib/meta";
export const dynamic = "force-dynamic";
export const metadata = { title: { default: "Gestion | HelloRabat", template: "%s | Gestion HelloRabat" }, robots: { index: false, follow: false } };

export default function GestionLayout({ children }) {
  return (
    <html lang="fr" className={sans.variable}>
      <body className="g">{children}</body>
    </html>
  );
}
