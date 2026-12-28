import Link from "next/link";
import { plural } from "@/lib/booking";
import { getDict } from "@/lib/i18n";
import { href } from "@/lib/routes";
import { referralDays } from "@/lib/server/referral";
import { getSettings } from "@/lib/server/settings";
import { site } from "@/lib/site";

// Says what the site really does. To read again whenever a form, a cookie or an outside service is added.
export default async function PrivacyPage({ lang }) {
  const t = getDict(lang);
  const { who, sections, rights, title, lead } = t.privacy;
  const [settings, days] = await Promise.all([getSettings(), referralDays()]);
  const about = [[who.name, settings.legal_name || site.name], [who.address, settings.legal_address], [who.notice, settings.legal_notice]].filter(([, value]) => value);

  return (
    <section className="privacy">
      <h1 className="t-title">{title}</h1>
      <p>{lead}</p>
      {[{ title: who.title, items: about }, ...sections].map((s) => (
        <div key={s.title}>
          <h2>{s.title}</h2>
          <dl>{s.items.map(([label, text]) => <div key={label}><dt>{label}</dt><dd><bdi>{text.replace("{days}", plural(t.affiliate.days, days, t.locale))}</bdi></dd></div>)}</dl>
        </div>
      ))}
      <h2>{rights.title}</h2>
      <p>{rights.text}</p>
      <p>{rights.cndp}</p>
      <p className="account-links">
        <Link className="link" href={href(lang, "/contact")}>{t.contact.title}</Link>
        <a className="link" href="https://www.cndp.ma/" target="_blank" rel="noopener noreferrer">{rights.site}</a>
      </p>
    </section>
  );
}
