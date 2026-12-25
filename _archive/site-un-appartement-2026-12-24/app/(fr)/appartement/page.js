import ApartmentPage from "@/components/pages/ApartmentPage";
import { pageMeta } from "@/lib/meta";

export const metadata = pageMeta("fr", "apartment");

export default function Page() {
  return <ApartmentPage lang="fr" />;
}
