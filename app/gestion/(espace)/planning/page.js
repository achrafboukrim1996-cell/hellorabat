import Link from "next/link";
import Icon from "@/components/gestion/Icon";
import ShowToday from "@/components/gestion/ShowToday";
import { Empty, Head, monthName, shortDay } from "@/components/gestion/ui";
import { addDays, addMonths, daysInMonth, formatDate, nightsBetween, today, weekday } from "@/lib/dates";
import { toRanges } from "@/lib/server/apartments";
import { can, requireUser } from "@/lib/server/auth";
import { all } from "@/lib/server/db";

export const metadata = { title: "Planning" };

export default async function Page({ searchParams }) {
  const user = await requireUser("planning");
  const asked = (await searchParams).mois;
  const now = today();
  const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(asked) ? asked : now.slice(0, 7);
  const first = `${month}-01`;
  const end = addMonths(first, 1);
  const count = daysInMonth(month);
  const days = Array.from({ length: count }, (_, i) => addDays(first, i));

  const [apartments, bookings, blocks, airbnb] = await Promise.all([
    all("SELECT id, name FROM apartments WHERE status <> 'archived' ORDER BY position, id"),
    all("SELECT id, apartment_id, check_in AS start, check_out AS stop, guest_name, referrer_id FROM bookings WHERE status = 'confirmed' AND check_in < ? AND check_out > ?", end, first),
    all("SELECT apartment_id, first_night AS start, free_day AS stop, note FROM blocks WHERE first_night < ? AND free_day > ?", end, first),
    all("SELECT i.apartment_id, i.night FROM ical_nights i LEFT JOIN nights n ON n.apartment_id = i.apartment_id AND n.night = i.night WHERE i.night >= ? AND i.night < ? AND n.night IS NULL ORDER BY i.night", addDays(first, -1), addDays(end, 1)), // one night more on each side, to know what goes on
  ]);

  // Commercials see that a night is taken, but not by whom unless they brought the booking
  const named = (b) => user.role !== "commercial" || b.referrer_id === user.id;
  const barsOf = (id) => [
    ...bookings.filter((b) => b.apartment_id === id).map((b) => ({ ...b, kind: "booking", text: named(b) ? b.guest_name : "Occupé", link: user.role !== "accueil" && named(b) ? `/gestion/reservations/${b.id}` : null })),
    ...blocks.filter((b) => b.apartment_id === id).map((b) => ({ ...b, kind: "block", text: (user.role === "admin" && b.note) || "Bloqué" })),
    ...toRanges(airbnb.filter((n) => n.apartment_id === id).map((n) => n.night)).map(([start, stop]) => ({ start, stop, kind: "airbnb", text: "Airbnb" })).filter((b) => b.stop > first && b.start < end),
  ];
  const books = can(user, "bookings");
  const go = (n) => `?mois=${addMonths(first, n).slice(0, 7)}`;

  return (
    <>
      <Head title={monthName(month)}>
        <Link className="g-link is-icon" href={go(-1)} aria-label="Mois précédent" title="Mois précédent"><Icon name="back" /></Link>
        <Link className="g-link" href="/gestion/planning">Aujourd’hui</Link>
        <Link className="g-link is-icon" href={go(1)} aria-label="Mois suivant" title="Mois suivant"><Icon name="next" /></Link>
      </Head>
      {apartments.length === 0 ? <Empty icon="apartments">Aucun appartement.</Empty> : (
        <div className="g-plan" tabIndex={0} role="region" aria-label="Planning du mois" style={{ "--days": count }}>
          <div className="g-plan-row is-head">
            <span className="g-plan-name" />
            <ShowToday key={month} />
            {days.map((d, i) => <span key={d} style={{ gridColumn: i + 2 }} className={[d === now && "is-now", weekday(d) > 4 && "is-weekend"].filter(Boolean).join(" ")}>{formatDate(d, "fr-FR", { weekday: "narrow" })}<b>{i + 1}</b></span>)}
          </div>
          {apartments.map((a) => (
            <div key={a.id} className="g-plan-row">
              <strong className="g-plan-name">{a.name}</strong>
              {days.map((d, i) => <i key={d} style={{ gridColumn: i + 2 }} className={d === now ? "is-now" : weekday(d) > 4 ? "is-weekend" : undefined}>{books && d >= now && <Link prefetch={false} tabIndex={-1} aria-hidden="true" title={`${a.name}, réserver à partir du ${shortDay(d)}`} href={`/gestion/reservations/nouvelle?appartement=${a.id}&arrivee=${d}`} />}</i>)}
              {barsOf(a.id).map((b) => {
                const from = b.start < first ? first : b.start;
                const to = b.stop > end ? end : b.stop;
                const props = {
                  className: ["g-plan-bar", `is-${b.kind}`, b.start < first && "is-before", b.stop > end && "is-after"].filter(Boolean).join(" "),
                  style: { gridColumn: `${nightsBetween(first, from) + 2} / span ${nightsBetween(from, to)}` },
                  title: `${b.text}, du ${shortDay(b.start)} au ${shortDay(b.stop)}`,
                };
                const key = `${b.kind}${b.start}`;
                return b.link ? <Link key={key} href={b.link} {...props}>{b.text}</Link> : <span key={key} {...props}>{b.text}</span>;
              })}
            </div>
          ))}
        </div>
      )}
      <div className="g-under">
        <p className="g-legend"><span className="is-booking">Réservation</span><span className="is-airbnb">Airbnb</span><span className="is-block">Dates bloquées</span></p>
        {books && <p className="g-note">Touchez un jour libre pour y créer une réservation.</p>}
      </div>
    </>
  );
}
