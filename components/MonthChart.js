import Link from "next/link";
import { labelled, plural } from "@/lib/booking";
import { formatDate } from "@/lib/dates";
import { centimes, money } from "@/lib/pricing";

// The first round number, in dirhams, that is high enough for the tallest month. Its half is round too.
function scaleFor(max) {
  const need = Math.max(10, Math.ceil(max / 100));
  const unit = 10 ** (String(need).length - 1);
  return [1, 2, 3, 4, 5, 6, 8, 10].find((k) => k * unit >= need) * unit;
}

// One column per month: what is earned in black, what is still to come in grey. A column opens its month in the list below.
export default function MonthChart({ months, t, link, chosen }) {
  const w = t.affiliate;
  const m = w.months;
  const total = (x) => x.done + x.pending;
  const scale = scaleFor(Math.max(...months.map(total)));
  const height = (amount) => ({ height: `${Math.max(0, amount) / scale}%` });
  const name = (x, options) => formatDate(`${x.month}-01`, t.locale, options);
  const full = { month: "long", year: "numeric" };
  const count = (x) => plural(w.count, x.count, t.locale);
  const busy = months.filter((x) => x.count > 0 || total(x));

  return (
    <>
      <figure className="chart">
        <figcaption>
          <span className="chart-key">{m.done}</span>
          <span className="chart-key is-coming">{m.coming}</span>
        </figcaption>
        <div className="chart-in">
          <p className="chart-scale" aria-hidden="true">{[scale, scale / 2, 0].map((n) => <span key={n}><bdi>{money(n, t.locale)}</bdi></span>)}</p>
          <ol>
            {months.map((x, i) => {
              const inside = (
                <>
                  <span className="chart-bar">
                    {x.pending > 0 && <i className="is-coming" style={height(x.pending)} />}
                    {x.done > 0 && <i style={height(x.done)} />}
                  </span>
                  <span className="chart-month" aria-hidden="true">
                    <span>{name(x, { month: "short" })}</span>
                    <span>{name(x, { month: "narrow" })}</span>
                    {(i === 0 || x.month.endsWith("-01")) && <small>{x.month.slice(0, 4)}</small>}
                  </span>
                </>
              );
              return (
                <li key={x.month}>
                  {busy.includes(x) ? (
                    <Link href={link(x.month)} className={chosen === x.month ? "is-on" : undefined}>
                      <span className="sr-only">{labelled(name(x, full), centimes(total(x), t.locale), t.locale)}, {count(x)}</span>
                      {inside}
                      <span className="chart-tip" aria-hidden="true"><strong>{centimes(total(x), t.locale)}</strong><span>{name(x, full)}</span><span>{count(x)}</span></span>
                    </Link>
                  ) : <span>{inside}</span>}
                </li>
              );
            })}
          </ol>
        </div>
      </figure>
      {busy.length > 0 && (
        <details>
          <summary>{m.numbers}</summary>
          <div className="chart-table">
            <table>
              <thead><tr><th scope="col">{m.month}</th><th scope="col">{w.bookings}</th><th scope="col">{w.turnover}</th><th scope="col">{m.commissions}</th></tr></thead>
              <tbody>{busy.map((x) => <tr key={x.month}><th scope="row">{name(x, full)}</th><td>{x.count}</td><td>{centimes(x.turnover, t.locale)}</td><td>{centimes(total(x), t.locale)}</td></tr>)}</tbody>
            </table>
          </div>
        </details>
      )}
    </>
  );
}
