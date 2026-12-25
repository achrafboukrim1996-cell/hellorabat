import "./globals.css";
import { Inter, Montserrat } from "next/font/google";
import Header from "@/components/Header";
import Footer from "@/components/Footer";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const montserrat = Montserrat({ subsets: ["latin"], weight: ["500", "700"], variable: "--font-montserrat", display: "swap" });

export const metadata = {
  title: "Accueil - HelloRabat",
  description: "Villas, appartements et lots de terrain à Rabat et sa région. Un interlocuteur unique, un parcours clair et sans surprise.",
  icons: { icon: "/logo.png" },
};

export default function RootLayout({ children }) {
  return (
    <html lang="fr" className={`${inter.variable} ${montserrat.variable}`}>
      <body>
        <Header />
        <main id="contenu">{children}</main>
        <Footer />
      </body>
    </html>
  );
}
