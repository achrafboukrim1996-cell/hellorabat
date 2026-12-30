import Link from "next/link";
import { redirect } from "next/navigation";
import { becomeAffiliate, leave, saveAffiliateDetails, saveAffiliatePassword } from "@/app/actions";
import { labelled, plural } from "@/lib/booking";
import { formatDate, formatRange } from "@/lib/dates";
import { getDict } from "@/lib/i18n";
import { centimes, pickRate, rateText } from "@/lib/pricing";
import { href } from "@/lib/routes";
import { showBank } from "@/lib/server/affiliates";
import { publicApartments } from "@/lib/server/apartments";
import { currentAffiliate, currentClient, currentUser } from "@/lib/server/auth";
import { allRates, broughtIn, byMonth, commissionLines, earned, earnedIn, paymentsTo, ratesOf, sumOf } from "@/lib/server/commissions";
import { qrPath } from "@/lib/server/qr";
import { clicksOf, linkOf, publicAddress, referralDays } from "@/lib/server/referral";
import { getSettings, whatsappUrl } from "@/lib/server/settings";
import { filterLines, periodsOf, readFilter } from "@/lib/server/statement";
import AccountForm from "../AccountForm";
import ButtonLink from "../ButtonLink";
import CopyField from "../Copy";
import Icon from "../gestion/Icon";
import { capital } from "../gestion/ui";
import ListFilter from "../ListFilter";
import MonthChart from "../MonthChart";
import PrivacyNote from "../PrivacyNote";
import { common, email, password, Shell } from "./AccountPages";
import "./affiliate.css";

const phone = (w, defaultValue) => ({ name: "phone", type: "tel", label: w.phone, autoComplete: "tel", dir: "ltr", maxLength: 40, required: true, defaultValue });
const city = (w, defaultValue) => ({ name: "city", label: w.city, autoComplete: "address-level2", maxLength: 60, defaultValue });
const bank = (w, defaultValue) => ({ name: "bank", label: w.bank, autoComplete: "off", dir: "ltr", maxLength: 60, defaultValue });

// What a new affiliate earns today
async function usualRate(t) {
  const { rate_type, rate_value } = pickRate(await allRates());
  return rateText(rate_type, rate_value, t.locale);
}

// The account opens with the form, and this page then gives way to the space. A guest who is logged in may join too.
export async function JoinPage({ lang }) {
  if (await currentUser()) redirect("/gestion");
  if (await currentAffiliate()) redirect(href(lang, "/affilie"));
  const t = getDict(lang);
  const w = t.affiliate.join;
  const guest = await currentClient();
  const name = { name: "name", label: t.account.signup.name, autoComplete: "name", maxLength: 80, required: true, defaultValue: guest?.name };
  const [before, after] = w.accept.split("{terms}");
  // In another tab: what is already typed must not be lost
  const accept = <>{before}<Link href={href(lang, "/conditions-affilies")} target="_blank">{w.terms}</Link>{after}</>;
  return (
    <Shell title={w.title} lead={w.lead}>
      <AccountForm {...common(t, lang)} action={becomeAffiliate} trap accept={accept} fields={[name, { ...email(t), defaultValue: guest?.email }, phone(t.affiliate), password(t.account.signup.password, "new-password")]} button={w.button}>
        <PrivacyNote lang={lang} />
        {!guest && <p className="account-links"><Link className="link" href={href(lang, "/connexion")}>{t.account.signup.have}</Link></p>}
      </AccountForm>
    </Shell>
  );
}

// Says what the site really does: to read again whenever the rules of the affiliation change
export async function TermsPage({ lang }) {
  const t = getDict(lang);
  const { title, lead, sections } = t.affiliate.terms;
  const [rate, days] = await Promise.all([usualRate(t), referralDays()]);
  const fill = (text) => text.replace("{rate}", rate).replace("{days}", plural(t.affiliate.days, days, t.locale));
  return (
    <section className="privacy">
      <h1 className="t-title">{title}</h1>
      <p>{lead}</p>
      {sections.map((s) => (
        <div key={s.title}>
          <h2>{s.title}</h2>
          <dl>{s.items.map(([label, text]) => <div key={label}><dt>{label}</dt><dd>{fill(text)}</dd></div>)}</dl>
        </div>
      ))}
      <p className="account-links">
        <Link className="link" href={href(lang, "/devenir-affilie")}>{t.affiliate.join.title}</Link>
        <Link className="link" href={href(lang, "/confidentialite")}>{t.privacy.title}</Link>
      </p>
    </section>
  );
}

const FIRST = 20; // bookings shown before "show all"

const Leave = ({ t, lang, className }) => <form action={leave}><input type="hidden" name="lang" value={lang} /><button className={className}>{t.account.mine.logout}</button></form>;

export async function AffiliatePage({ lang, search }) {
  const me = await currentAffiliate();
  if (!me) redirect(href(lang, "/connexion"));
  const t = getDict(lang);
  const w = t.affiliate;
  // After a refusal or a suspension, nothing else is even read
  if (me.status !== "active") {
    const { title, lead } = me.status === "suspended" ? w.suspended : w.refused;
    return (
      <Shell title={title} lead={lead}>
        <div className="account-links">
          <Link className="link" href={href(lang, "/contact")}>{t.contact.title}</Link>
          <Leave t={t} lang={lang} className="link" />
        </div>
      </Shell>
    );
  }

  const [lines, payments, apartments, address, days, clicks, guest, settings] = await Promise.all([commissionLines(me.id), paymentsTo(me.id), publicApartments(), publicAddress(), referralDays(), clicksOf(me.id), currentClient(), getSettings()]);
  const { usual, special } = await ratesOf(me.id, apartments);
  const sum = (...states) => centimes(states.reduce((n, state) => n + sumOf(lines, state), 0), t.locale);
  const number = (n) => new Intl.NumberFormat(t.locale).format(n);
  const own = linkOf(address, me.code);
  const qr = qrPath(own);
  const rate = (r) => rateText(r.rate_type, r.rate_value, t.locale);
  const brought = broughtIn(lines, me.id);
  const months = byMonth(lines, me.id);
  const copy = (link) => <CopyField text={link} label={w.copy} copied={w.copied} />;
  const share = (link, message) => <a className="aff-btn" href={whatsappUrl("", `${message}\n${link}`)} target="_blank" rel="noopener noreferrer"><Icon name="whatsapp" />{w.share}</a>;
  const long = { day: "numeric", month: "long", year: "numeric" };
  const state = (l) => (l.state === "cancelled" ? t.account.mine.status.cancelled : l.state === "paid" ? w[l.amount < 0 ? "deductedOn" : "paidOn"].replace("{date}", formatDate(l.paid_on, t.locale, long)) : l.amount < 0 ? w.toDeduct : w[l.state === "due" ? "due" : "waiting"]);

  const look = (l) => (l.state === "cancelled" ? "is-none" : l.state === "pending" ? "is-wait" : "is-done");

  // The list, its filters and the files always show the same bookings
  const flats = new Map(lines.map((l) => [l.apartment_id, l.apartment]));
  const asked = readFilter(search);
  const filter = { ...asked, apartment: flats.has(asked.apartment) ? asked.apartment : 0 };
  const chosen = Object.entries({ periode: filter.period, etat: filter.state, appartement: filter.apartment }).filter(([, value]) => value);
  const page = href(lang, "/affilie");
  const to = (path, more) => `${path}?${new URLSearchParams([...chosen, ...more])}`;
  const found = filterLines(lines, filter);
  const listed = search.tout ? found : found.slice(0, FIRST);

  const lists = [
    ["periode", w.filter.period, filter.period, [["", w.filter.always], ...periodsOf(lines, filter.period, t.locale).map(([value, text]) => [value, capital(text)])]],
    ["etat", w.filter.state, filter.state, [["", t.catalog.any], ["pending", w.waiting], ["due", w.due], ...(payments.length ? [["paid", w.paid]] : []), ["cancelled", t.account.mine.status.cancelled]]],
    ["appartement", w.filter.flat, filter.apartment || "", [["", t.catalog.any], ...[...flats].sort((a, b) => a[1].localeCompare(b[1], "fr"))]],
  ];

  return (
    <section className="aff"><div className="aff-in">
      <div className="aff-head">
        <div>
          <h1>{w.title}</h1>
          <p><span>{me.name}</span><span>{w.code} <bdi>{me.code}</bdi></span></p>
        </div>
        <ButtonLink href={href(lang, "/appartements")}>{w.book}</ButtonLink>
      </div>

      <section className="aff-card aff-link">
        <div>
          <h2>{w.link}</h2>
          <p className="aff-note">{w.linkNote.replace("{days}", plural(w.days, days, t.locale))}</p>
          {copy(own)}
          <p className="aff-actions">{share(own, w.message)}</p>
          <details>
            <summary>{w.flats}</summary>
            <ul className="aff-lines">{apartments.map((a) => <li key={a.id}><span lang="fr">{a.name}</span>{copy(linkOf(address, me.code, `/appartements/${a.slug}`))}{share(linkOf(address, me.code, `/appartements/${a.slug}`), w.flatMessage.replace("{name}", () => a.name))}</li>)}</ul>
          </details>
        </div>
        <figure className="aff-qr">
          <svg viewBox={`0 0 ${qr.size} ${qr.size}`} role="img" aria-label={w.qr.alt} shapeRendering="crispEdges"><path d={qr.path} /></svg>
          <figcaption>{w.qr.note}<br /><a href="/affilie/qr" download>{w.qr.save}</a></figcaption>
        </figure>
      </section>

      <dl className="aff-figures">
        <div><dt>{w.earned}</dt><dd>{sum("due", "paid")}</dd></div>
        <div><dt>{w.waiting}</dt><dd>{sum("pending")}</dd></div>
        <div><dt>{w.rate}</dt><dd>{rate(usual)}</dd></div>
        <div><dt>{w.bookings}</dt><dd>{number(brought.count)}</dd></div>
        <div><dt>{w.turnover}</dt><dd>{centimes(brought.turnover, t.locale)}</dd></div>
        <div><dt>{w.clicks}</dt><dd>{number(clicks)}</dd></div>
      </dl>
      <div>
        <p className="aff-note">{w.howDue}</p>
        {special.length > 0 && (
          <details>
            <summary>{w.rates}</summary>
            <ul className="aff-lines">{special.map((r) => <li key={r.id}><span lang="fr">{r.name}</span><strong>{rate(r)}</strong></li>)}</ul>
          </details>
        )}
      </div>

      {months.some((m) => m.done || m.pending) && (
        <section className="aff-card">
          <h2>{w.months.title}</h2>
          <p className="aff-note">{w.months.note}</p>
          <MonthChart months={months} t={t} chosen={filter.period} link={(month) => `${page}?periode=${month}#reservations`} />
        </section>
      )}

      <section className="aff-card" id="reservations">
        <div className="aff-top">
          <h2>{w.bookings}</h2>
          {lines.length > 0 && (
            <p className="aff-actions">
              <a className="aff-btn" href={to("/affilie/releve", [["format", "pdf"]])}>{w.pdf}</a>
              <a className="aff-btn" href={to("/affilie/releve", [])}>{w.export}</a>
            </p>
          )}
        </div>
        {lines.length === 0 ? <p className="aff-note">{t.account.mine.none}</p> : (
          <>
            <ListFilter action={page} lists={lists} button={t.catalog.apply} />
            <p className="aff-count" role="status">
              <strong>{found.length ? plural(w.count, new Set(found.map((l) => l.booking_id)).size, t.locale) : w.filter.none}</strong>
              {found.length > 0 && <span>{labelled(w.months.commissions, centimes(earnedIn(found), t.locale), t.locale)}</span>}
              {chosen.length > 0 && <Link className="aff-text" href={page} scroll={false}>{t.catalog.reset}</Link>}
            </p>
            {listed.length > 0 && (
              <ul className="aff-rows has-state">
                {listed.map((b) => (
                  <li key={b.id} className={b.state === "cancelled" ? "is-off" : undefined}>
                    <div>
                      <h3 lang="fr">{b.apartment}</h3>
                      <p className="aff-meta">
                        <span>{formatRange(b.check_in, b.check_out, t.locale, long)}</span>
                        <bdi>{b.ref}</bdi>
                        {b.kind === "adjustment" && <span>{w.adjusted[b.note]}</span>}
                        {/* The name of a guest who booked alone, by the link, is not shown */}
                        {b.kind === "booking" && b.created_by === me.id && b.referrer_id === me.id && <><bdi>{b.guest_name}</bdi><Link className="aff-text" href={href(b.lang, `/reservation/${b.ref}?cle=${b.access_key}`)}>{w.guestPage}</Link></>}
                      </p>
                    </div>
                    <span className={`aff-tag ${look(b)}`}>{state(b)}</span>
                    <p className="aff-sum"><strong>{centimes(earned(b), t.locale)}</strong>{b.kind === "booking" && b.state !== "cancelled" && <><br />{w.of.replace("{rate}", rate(b)).replace("{amount}", centimes(b.base, t.locale))}</>}</p>
                  </li>
                ))}
              </ul>
            )}
            {listed.length < found.length && <p className="aff-more"><Link className="aff-btn" href={to(page, [["tout", 1]])} scroll={false}>{w.showAll}</Link></p>}
          </>
        )}
      </section>

      {/* The owner pays outside the site. This is only here for whoever they chose to write it down for. */}
      {payments.length > 0 && (
        <section className="aff-card" id="paiements">
          <h2>{w.payments}</h2>
          <ul className="aff-rows">
            {payments.map((p) => (
              <li key={p.id}>
                <div>
                  <h3>{formatDate(p.paid_on, t.locale, long)}</h3>
                  {p.method && <p>{w.methods[p.method]}{p.reference && <>, <bdi>{p.reference}</bdi></>}</p>}
                  <p>{lines.filter((l) => l.payment_id === p.id).map((l, i) => <span key={l.id}>{i > 0 && ", "}<bdi className="aff-ref">{l.ref}</bdi></span>)}</p>
                </div>
                <p className="aff-sum"><strong>{centimes(p.amount, t.locale)}</strong></p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="aff-two">
        <section className="aff-card">
          <h2>{w.details}</h2>
          <AccountForm {...common(t, lang)} action={saveAffiliateDetails} fields={[phone(w, me.phone), city(w, me.city), bank(w, showBank(me.bank))]} button={t.account.choose.button} saved={w.saved} />
        </section>
        <section className="aff-card">
          <h2>{t.account.mine.change}</h2>
          <AccountForm {...common(t, lang)} action={saveAffiliatePassword} fields={[password(w.current, "current-password", "current"), password(t.account.choose.password, "new-password")]} button={t.account.choose.button} saved={w.saved} />
        </section>
      </div>
      <div className="aff-end">
        {settings.whatsapp && <a href={whatsappUrl(settings.whatsapp)} target="_blank" rel="noopener noreferrer">{t.nav.whatsapp}</a>}
        {guest && <Link href={href(lang, "/mon-compte")}>{t.account.mine.title}</Link>}
        <Link href={href(lang, "/conditions-affilies")}>{w.terms.title}</Link>
        <Leave t={t} lang={lang} />
      </div>
    </div></section>
  );
}
