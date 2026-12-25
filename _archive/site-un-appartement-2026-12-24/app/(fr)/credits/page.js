import CreditsPage from "@/components/pages/CreditsPage";
import { pageMeta } from "@/lib/meta";

export const metadata = pageMeta("fr", "credits");

export default function Page() {
  return <CreditsPage lang="fr" />;
}
