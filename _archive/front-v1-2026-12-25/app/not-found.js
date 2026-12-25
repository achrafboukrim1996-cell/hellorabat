import Link from "next/link";
import Logo from "@/components/Logo";
import { sans } from "@/lib/fonts";
import { getDict } from "@/lib/i18n";
import { href } from "@/lib/routes";

export const metadata = { title: "404 | HelloRabat", robots: { index: false } };

export default function NotFound() {
  return (
    <html lang="fr" className={sans.variable}>
      <body className="missing">
        <header><Link href="/" aria-label={getDict("fr").nav.home}><Logo /></Link></header>
        <main>
          {["fr", "en"].map((lang) => {
            const t = getDict(lang).notFound;
            return (
              <section key={lang} lang={lang}>
                <h1 className="t-title">{t.title}</h1>
                <p>{t.text}</p>
                <a className="link" href={href(lang)}>{t.back}</a>
              </section>
            );
          })}
        </main>
      </body>
    </html>
  );
}
