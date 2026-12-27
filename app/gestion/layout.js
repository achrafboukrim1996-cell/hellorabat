import { sans } from "@/lib/fonts";
import "./gestion.css";

export const viewport = { width: "device-width", initialScale: 1, themeColor: "#111111" };
export const dynamic = "force-dynamic";
export const metadata = { title: { default: "Gestion | HelloRabat", template: "%s | Gestion HelloRabat" }, robots: { index: false, follow: false } };

export default function GestionLayout({ children }) {
  return (
    <html lang="fr" className={sans}>
      <body className="g">{children}</body>
    </html>
  );
}
