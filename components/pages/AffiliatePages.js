import Link from "next/link";
import { redirect } from "next/navigation";
import { askAffiliation, leave, saveAffiliateDetails, saveAffiliatePassword } from "@/app/actions";
import { labelled, plural } from "@/lib/booking";
import { formatDate, formatRange } from "@/lib/dates";
import { getDict } from "@/lib/i18n";
import { centimes, rateText } from "@/lib/pricing";
import { href } from "@/lib/routes";
import { showBank } from "@/lib/server/affiliates";
import { publicApartments } from "@/lib/server/apartments";
import { currentAffiliate } from "@/lib/server/auth";
import { commissionLines, earned, ratesOf, sumOf } from "@/lib/server/commissions";
import { mailReady } from "@/lib/server/mail";
import { clicksOf, linkOf, publicAddress, referralDays } from "@/lib/server/referral";
import AccountForm from "../AccountForm";
import CopyButton from "../gestion/CopyButton";
import { common, email, password, Shell, skipIfLoggedIn } from "./AccountPages";

const phone = (w, defaultValue) => ({ name: "phone", type: "tel", label: w.phone, autoComplete: "tel", dir: "ltr", maxLength: 40, required: true, defaultValue });
const city = (w, defaultValue) => ({ name: "city", label: w.city, autoComplete: "address-level2", maxLength: 60, required: true, defaultValue });
const bank = (w, defaultValue) => ({ name: "bank", label: w.bank, autoComplete: "off", dir: "ltr", maxLength: 60, defaultValue });

export async function JoinPage({ lang }) {
  await skipIfLoggedIn(lang);
  const t = getDict(lang);
  const w = t.affiliate.join;
  if (!mailReady()) return <Shell title={w.title} lead={w.lead}><p className="account-sent">{w.closed}</p><p className="account-links"><Link className="link" href={href(lang, "/contact")}>{t.contact.title}</Link></p></Shell>;
  const name = { name: "name", label: t.account.signup.name, autoComplete: "name", maxLength: 80, required: true };
  return (
    <Shell title={w.title} lead={w.lead}>
      <AccountForm {...common(t, lang)} action={askAffiliation} trap fields={[name, phone(t.affiliate), email(t), city(t.affiliate), password(t.account.signup.password, "new-password"), bank(t.affiliate)]} button={w.button} sent={w.sent}>
        <p className="account-links"><Link className="link" href={href(lang, "/connexion")}>{t.account.signup.have}</Link></p>
      </AccountForm>
    </Shell>
  );
}

const Leave = ({ t, lang }) => <form action={leave}><input type="hidden" name="lang" value={lang} /><button className="link">{t.account.mine.logout}</button></form>;

export async function AffiliatePage({ lang }) {
  const me = await currentAffiliate();
  if (!me) redirect(href(lang, "/connexion"));
  const t = getDict(lang);
  const w = t.affiliate;
  // Until the owner has said yes, and after a refusal or a suspension, nothing else is even read
  if (me.status !== "active") {
    const { title, lead } = w[me.status];
    return (
      <Shell title={title} lead={lead}>
        <div className="account-links">
          {lead && <Link className="link" href={href(lang, "/contact")}>{t.contact.title}</Link>}
          <Leave t={t} lang={lang} />
        </div>
      </Shell>
    );
  }

  const [lines, apartments, address, days, clicks] = await Promise.all([commissionLines(me.id), publicApartments(), publicAddress(), referralDays(), clicksOf(me.id)]);
  const { usual, special } = await ratesOf(me.id, apartments);
  const sum = (state) => centimes(sumOf(lines, state), t.locale);
  const rate = (r) => rateText(r.rate_type, r.rate_value, t.locale);
  const brought = new Set(lines.filter((l) => l.booking_status === "confirmed" && l.referrer_id === me.id).map((l) => l.booking_id)).size;
  const copy = (text) => <span className="aff-copy"><code dir="ltr">{text}</code><CopyButton className="link" text={text} label={w.copy} copied={w.copied} /></span>;
  const long = { day: "numeric", month: "long", year: "numeric" };
  const state = (l) => (l.state === "cancelled" ? t.account.mine.status.cancelled : l.state === "paid" ? w[l.amount < 0 ? "deductedOn" : "paidOn"].replace("{date}", formatDate(l.paid_on, t.locale, long)) : l.amount < 0 ? w.toDeduct : w[l.state === "due" ? "due" : "waiting"]);

  return (
    <section className="mine">
      <h1 className="t-title">{w.title}</h1>
      <p className="mine-lead">{me.name}<br />{w.code} <bdi>{me.code}</bdi></p>
      <p className="aff-book"><Link className="btn" href={href(lang, "/appartements")}>{w.book}</Link></p>
      <dl className="aff-figures">
        <div><dt>{w.waiting}</dt><dd>{sum("pending")}</dd></div>
        <div><dt>{w.due}</dt><dd>{sum("due")}</dd></div>
        <div><dt>{w.paid}</dt><dd>{sum("paid")}</dd></div>
        <div><dt>{w.bookings}</dt><dd>{brought}</dd></div>
        <div><dt>{w.rate}</dt><dd>{rate(usual)}</dd></div>
      </dl>
      <p className="aff-note">{w.howDue}</p>

      <section>
        <h2 className="t-heading">{w.link}</h2>
        <p className="aff-note">{w.linkNote.replace("{days}", plural(w.days, days, t.locale))}</p>
        <div className="aff-copy">{copy(linkOf(address, me.code))}</div>
        <p className="aff-note">{labelled(w.clicks, new Intl.NumberFormat(t.locale).format(clicks), t.locale)}</p>
        <details>
          <summary>{w.flats}</summary>
          <ul className="aff-lines">{apartments.map((a) => <li key={a.id}><span lang="fr">{a.name}</span>{copy(linkOf(address, me.code, `/appartements/${a.slug}`))}</li>)}</ul>
        </details>
        {special.length > 0 && (
          <details>
            <summary>{w.rates}</summary>
            <ul className="aff-lines">{special.map((r) => <li key={r.id}><span lang="fr">{r.name}</span><strong>{rate(r)}</strong></li>)}</ul>
          </details>
        )}
      </section>

      <section>
        <h2 className="t-heading">{w.bookings}</h2>
        {lines.length === 0 ? <p className="aff-note">{t.account.mine.none}</p> : (
          <>
            <ul className="aff-lines">
              {lines.map((b) => (
                <li key={b.id}>
                  <div>
                    <h3 lang="fr">{b.apartment}</h3>
                    <p>{formatRange(b.check_in, b.check_out, t.locale, long)}</p>
                    <p><bdi>{b.ref}</bdi>{b.kind === "adjustment" && <>, {w.adjusted[b.note]}</>}</p>
                    {/* The name of a guest who booked alone, by the link, is not shown */}
                    {b.kind === "booking" && b.created_by === me.id && b.referrer_id === me.id && <p><bdi>{b.guest_name}</bdi>, <Link className="aff-guest" href={href(b.lang, `/reservation/${b.ref}?cle=${b.access_key}`)}>{w.guestPage}</Link></p>}
                  </div>
                  <p><strong>{centimes(earned(b), t.locale)}</strong>{b.kind === "booking" && b.state !== "cancelled" && <><br />{w.of.replace("{rate}", rate(b)).replace("{amount}", centimes(b.base, t.locale))}</>}<br />{state(b)}</p>
                </li>
              ))}
            </ul>
            <p className="account-links"><a className="link" href="/affilie/releve">{w.export}</a></p>
          </>
        )}
      </section>

      <section>
        <h2 className="t-heading">{w.details}</h2>
        <AccountForm {...common(t, lang)} action={saveAffiliateDetails} fields={[phone(w, me.phone), city(w, me.city), bank(w, showBank(me.bank))]} button={t.account.choose.button} saved={w.saved} />
      </section>
      <section>
        <h2 className="t-heading">{t.account.mine.change}</h2>
        <AccountForm {...common(t, lang)} action={saveAffiliatePassword} fields={[password(w.current, "current-password", "current"), password(t.account.choose.password, "new-password")]} button={t.account.choose.button} saved={w.saved} />
      </section>
      <div className="account-links"><Leave t={t} lang={lang} /></div>
    </section>
  );
}
