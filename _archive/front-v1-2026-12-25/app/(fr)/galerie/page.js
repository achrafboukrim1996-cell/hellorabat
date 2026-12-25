import GalleryPage from "@/components/pages/GalleryPage";
import { pageMeta } from "@/lib/meta";
import { langOf } from "@/lib/routes";

export const generateMetadata = async ({ params }) => pageMeta(await langOf(params), "gallery");

export default async function Page({ params }) {
  return <GalleryPage lang={await langOf(params)} />;
}
