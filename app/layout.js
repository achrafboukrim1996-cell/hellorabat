import "./globals.css";
import "@/lib/fonts";

// The real <html> shells live in (fr), [lang] and not-found, so that each language sets its own lang and dir.
export default function RootLayout({ children }) {
  return children;
}
