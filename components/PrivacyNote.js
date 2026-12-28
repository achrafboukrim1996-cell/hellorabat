import Link from "next/link";
import { getDict } from "@/lib/i18n";
import { href } from "@/lib/routes";

// Under every form that asks somebody for their details
export default function PrivacyNote({ lang }) {
  const { note, title } = getDict(lang).privacy;
  return <p className="form-privacy">{note} <Link href={href(lang, "/confidentialite")} prefetch={false}>{title}</Link></p>;
}
