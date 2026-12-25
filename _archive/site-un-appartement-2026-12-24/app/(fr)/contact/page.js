import ContactPage from "@/components/pages/ContactPage";
import { pageMeta } from "@/lib/meta";

export const metadata = pageMeta("fr", "contact");

export default function Page() {
  return <ContactPage lang="fr" />;
}
