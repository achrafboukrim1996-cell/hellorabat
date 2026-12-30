import Link from "next/link";
import { redirect } from "next/navigation";
import { askPassword, confirmAccount, createAccount, leave, login, savePassword } from "@/app/actions";
import { labelled } from "@/lib/booking";
import { formatRange, today } from "@/lib/dates";
import { getDict } from "@/lib/i18n";
import { money } from "@/lib/pricing";
import { href } from "@/lib/routes";
import { readLink } from "@/lib/server/accounts";
import { publicApartments } from "@/lib/server/apartments";
import { currentAffiliate, currentClient, currentUser } from "@/lib/server/auth";
import { clientBookings } from "@/lib/server/bookings";
import { mailReady } from "@/lib/server/mail";
import AccountForm from "../AccountForm";
import ButtonLink from "../ButtonLink";
import Photo from "../Photo";
import PrivacyNote from "../PrivacyNote";

export const email = (t) => ({ name: "email", type: "email", label: t.account.email, autoComplete: "username", dir: "ltr", maxLength: 160, required: true });
export const password = (label, autoComplete, name = "password") => ({ name, type: "password", label, autoComplete, dir: "ltr", maxLength: 200, required: true });
export const common = (t, lang) => ({ errors: t.account.errors, sending: t.checkout.sending, show: t.account.show, hidden: { lang } });

export function Shell({ title, lead, children }) {
  return (
    <section className="contact account">
      <div>
        <h1 className="t-title">{title}</h1>
        {lead && <p>{lead}</p>}
      </div>
      <div>{children}</div>
    </section>
  );
}

// Somebody already logged in goes straight to their own space
export async function skipIfLoggedIn(lang) {
  if (await currentUser()) redirect("/gestion");
  if (await currentAffiliate()) redirect(href(lang, "/affilie"));
  if (await currentClient()) redirect(href(lang, "/mon-compte"));
}

// The team's door stays open to somebody logged in as an affiliate or a guest: sending them back to their own space
// would leave them no way to reach the team's.
async function TeamLogin({ lang }) {
  if (await currentUser()) redirect("/gestion");
  const t = getDict(lang);
  const [w, words] = [t.account.login, t.account.team];
  const own = (await currentAffiliate()) ? ["/affilie", t.nav.affiliate] : (await currentClient()) ? ["/mon-compte", t.nav.account] : null;
  return (
    <Shell title={t.footer.team} lead={own ? words.other : words.lead}>
      <AccountForm {...common(t, lang)} hidden={{ lang, space: "team" }} action={login} fields={[email(t), password(t.account.password, "current-password")]} button={w.button}>
        <p className="account-links">
          <Link className="link" href={href(lang, "/mot-de-passe")}>{w.forgot}</Link>
          {own && <Link className="link" href={href(lang, own[0])}>{own[1]}</Link>}
        </p>
      </AccountForm>
    </Shell>
  );
}

export async function LoginPage({ lang, team }) {
  if (team) return <TeamLogin lang={lang} />;
  await skipIfLoggedIn(lang);
  const t = getDict(lang);
  const w = t.account.login;
  return (
    <Shell title={w.title} lead={w.lead}>
      <AccountForm {...common(t, lang)} action={login} fields={[email(t), password(t.account.password, "current-password")]} button={w.button}>
        <p className="account-links">
          <Link className="link" href={href(lang, "/mot-de-passe")}>{w.forgot}</Link>
          <Link className="link" href={href(lang, "/inscription")}>{w.create}</Link>
          <Link className="link" href={href(lang, "/devenir-affilie")}>{t.nav.join}</Link>
        </p>
      </AccountForm>
    </Shell>
  );
}

export async function SignUpPage({ lang }) {
  await skipIfLoggedIn(lang);
  const t = getDict(lang);
  const w = t.account.signup;
  const links = <p className="account-links"><Link className="link" href={href(lang, "/connexion")}>{w.have}</Link></p>;
  if (!mailReady()) return <Shell title={w.title} lead={w.lead}><p className="account-sent">{w.closed}</p>{links}</Shell>;
  const fields = [
    { name: "name", label: w.name, autoComplete: "name", maxLength: 120, required: true },
    email(t),
    { name: "phone", type: "tel", label: w.phone, autoComplete: "tel", dir: "ltr", maxLength: 40 },
    password(w.password, "new-password"),
  ];
  return <Shell title={w.title} lead={w.lead}><AccountForm {...common(t, lang)} action={createAccount} trap fields={fields} button={w.button} sent={w.sent}><PrivacyNote lang={lang} />{links}</AccountForm></Shell>;
}

function Expired({ t, lang, to }) {
  const w = t.account.expired;
  return <Shell title={w.title} lead={w.lead}><ButtonLink href={href(lang, to)}>{to === "/connexion" ? t.account.login.button : w.again}</ButtonLink></Shell>;
}

// Opened from the e-mail. Nothing happens before the button is pressed: some mailboxes open every link by themselves.
export async function ConfirmPage({ lang, secret }) {
  const t = getDict(lang);
  const w = t.account.confirm;
  if (!(await readLink("email", secret))) return <Expired t={t} lang={lang} to="/connexion" />;
  return (
    <Shell title={w.title} lead={w.lead}>
      <AccountForm {...common(t, lang)} hidden={{ lang, secret }} action={confirmAccount} fields={[password(t.account.password, "current-password")]} button={w.button}>
        <p className="account-links"><Link className="link" href={href(lang, "/mot-de-passe")}>{t.account.login.forgot}</Link></p>
      </AccountForm>
    </Shell>
  );
}

export async function PasswordPage({ lang, secret }) {
  const t = getDict(lang);
  const { forgot, choose } = t.account;
  if (secret !== undefined) {
    if (!(await readLink("password", secret))) return <Expired t={t} lang={lang} to="/mot-de-passe" />;
    return <Shell title={choose.title} lead={choose.lead}><AccountForm {...common(t, lang)} hidden={{ lang, secret }} action={savePassword} fields={[password(choose.password, "new-password")]} button={choose.button} /></Shell>;
  }
  if (!mailReady()) return <Shell title={forgot.title} lead={forgot.closed}><ButtonLink href={href(lang, "/contact")}>{t.contact.title}</ButtonLink></Shell>;
  return <Shell title={forgot.title} lead={forgot.lead}><AccountForm {...common(t, lang)} action={askPassword} fields={[email(t)]} button={forgot.button} sent={forgot.sent} /></Shell>;
}

export async function MyAccountPage({ lang }) {
  const client = await currentClient();
  if (!client) redirect(href(lang, "/connexion"));
  const t = getDict(lang);
  const w = t.account.mine;
  const [bookings, apartments] = await Promise.all([clientBookings(client), publicApartments()]);
  const now = today();
  const statusOf = (b) => (b.status === "cancelled" ? "cancelled" : b.check_out <= now ? "past" : b.check_in <= now ? "current" : "confirmed");
  const open = (b) => ["confirmed", "current"].includes(statusOf(b));
  const groups = [[w.coming, bookings.filter(open)], [w.past, bookings.filter((b) => !open(b)).reverse()]];

  return (
    <section className="mine">
      <h1 className="t-title">{w.title}</h1>
      <p className="mine-lead">{client.name}<br />{w.lead.split("{email}")[0]}<bdi>{client.email}</bdi>{w.lead.split("{email}")[1]}</p>
      {bookings.length === 0 && <div className="mine-none"><p>{w.none}</p><ButtonLink href={href(lang, "/appartements")}>{t.catalog.all}</ButtonLink></div>}
      {groups.map(([title, list]) => list.length > 0 && (
        <section key={title}>
          <h2 className="t-heading">{title}</h2>
          <ul className="mine-list">
            {list.map((b) => {
              const photo = apartments.find((a) => a.id === b.apartment_id)?.photos[0];
              const status = statusOf(b);
              return (
                <li key={b.id}>
                  <span className="mine-photo">{photo && <Photo photo={photo} alt="" fill sizes="160px" />}</span>
                  <div>
                    <h3 lang="fr">{b.apartment}</h3>
                    <p>{formatRange(b.check_in, b.check_out, t.locale, { day: "numeric", month: "long", year: "numeric" })}</p>
                    <p><strong>{w.status[status]}</strong></p>
                    {status !== "cancelled" && <p>{labelled(b.paid ? w.paid : w.unpaid, money(b.total, t.locale), t.locale)}</p>}
                  </div>
                  <Link className="link" href={href(lang, `/reservation/${b.ref}?cle=${b.access_key}`)} aria-label={`${w.see} ${b.ref}`}>{w.see}</Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <div className="account-links">
        <Link className="link" href={href(lang, "/mot-de-passe")}>{w.change}</Link>
        <form action={leave}><input type="hidden" name="lang" value={lang} /><button className="link">{w.logout}</button></form>
      </div>
    </section>
  );
}
