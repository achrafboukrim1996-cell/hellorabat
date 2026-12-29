import { formatDate, formatRange, today } from "../dates";
import { centimes, decimal, rateText } from "../pricing";
import { roles } from "./auth";
import { commissionLines, earned, earnedIn, everyLine, meansOf, methods, paymentsTo, ranking, sumOf } from "./commissions";
import { csv } from "./csv";
import { MARGIN, MUTED, openPdf } from "./pdf";

// "due" is earned: the stay is over. "paid" is earned too, and the owner noted that they paid it, which they do outside the site.
export const states = { pending: "En attente", due: "Acquise", paid: "Payée", cancelled: "Annulée" };
export const notes = { cancelled: "Réservation annulée après paiement", changed: "Séjour modifié après paiement", moved: "Réservation comptée à quelqu’un d’autre après paiement" };

// An amount to take back is never "paid"
const stateOf = (l) => (l.amount < 0 && l.state === "due" ? "À déduire" : l.amount < 0 && l.state === "paid" ? "Déduite" : states[l.state]);

/* ---------- filters, the same for the list on the page and for the files ---------- */

// Reads ?periode=2026 or 2026-12, &etat= and &appartement=. Whatever makes no sense is ignored.
export function readFilter(query) {
  const text = (name) => (typeof query[name] === "string" ? query[name] : "");
  return {
    period: /^\d{4}(-(0[1-9]|1[0-2]))?$/.test(text("periode")) ? text("periode") : "",
    state: Object.hasOwn(states, text("etat")) ? text("etat") : "",
    apartment: Number(text("appartement")) || 0,
  };
}

// A stay belongs to the month of its departure, when its commission is earned. What was paid is earned as well.
export const filterLines = (lines, { period, state, apartment }) =>
  lines.filter((l) => l.check_out.startsWith(period) && (!state || l.state === state || (state === "due" && l.state === "paid")) && (!apartment || l.apartment_id === apartment));

// The years and months that have a stay, the latest first, each year before its months. The chosen one stays in the list.
export function periodsOf(lines, chosen, locale) {
  const dates = [...lines.map((l) => l.check_out.slice(0, 7)), chosen].filter(Boolean);
  const last = (period) => (period.length < 7 ? `${period}-99` : period);
  return [...new Set(dates.flatMap((d) => [d.slice(0, 4), d]))].sort((a, b) => (last(a) < last(b) ? 1 : -1)).map((p) => [p, p.length < 7 ? p : formatDate(`${p}-01`, locale, { month: "long", year: "numeric" })]);
}

// The ranking has its own: ?periode= and ?role=
export const readRanking = (query) => ({ period: readFilter(query).period, role: ["commercial", "courtier"].includes(query.role) ? query.role : "" });

const capital = (text) => text[0].toUpperCase() + text.slice(1);
const long = (date) => formatDate(date, "fr-FR", { day: "numeric", month: "long", year: "numeric" });

// What the statement covers, in words
function scopeOf({ period, state, apartment }, lines) {
  const time = !period ? "Toutes les dates" : period.length === 4 ? `Année ${period}` : capital(formatDate(`${period}-01`, "fr-FR", { month: "long", year: "numeric" }));
  return [time, state && states[state], apartment && (lines.find((l) => l.apartment_id === apartment)?.apartment ?? "Autre appartement")].filter(Boolean).join(", ");
}

/* ---------- files ---------- */

const plain = (name) => name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase();
const fileName = ({ name, code }, { period }) => ["commissions", plain(name) || plain(code), period || today()].join("-");

const labels = ["Référence", "Appartement", "Arrivée", "Départ", "Montant du séjour (DH)", "Taux", "Commission (DH)", "État", "Payée le", "Mode de paiement", "Référence du paiement", "Remarque"];
const cells = (l) => [l.ref, l.apartment, l.check_in, l.check_out, l.kind === "booking" ? decimal(l.base) : "", l.kind === "booking" ? rateText(l.rate_type, l.rate_value) : "", decimal(earned(l)), stateOf(l), l.paid_on, methods[l.method], l.reference, l.kind === "adjustment" ? notes[l.note] : ""];

function toCsv(person, filter, all, lines) {
  const total = (...states) => decimal(states.reduce((n, state) => n + sumOf(lines, state), 0));
  return csv(fileName(person, filter), [
    ["Relevé de commissions", person.name, today(), scopeOf(filter, all)],
    [],
    labels,
    ...lines.map(cells),
    [],
    ["En attente (DH)", total("pending")],
    ["Acquis (DH)", total("due", "paid")],
    ...(lines.some((l) => l.state === "paid") ? [["Dont payé (DH)", total("paid")]] : []),
  ]);
}

// For the owner: every commission of everybody, and the ranking. A RIB is never in a file.
export async function allCommissions(query) {
  const filter = readFilter(query);
  const lines = filterLines(await everyLine(), filter);
  return csv(`commissions-${filter.period || today()}`, [["Personne", "Rôle", ...labels], ...lines.map((l) => [l.person, roles[l.role], ...cells(l)])]);
}

export async function rankingFile(query) {
  const filter = readRanking(query);
  const rows = await ranking(await everyLine(), filter);
  return csv(`classement-${filter.period || today()}`, [
    ["Rang", "Nom", "Rôle", "Code", "Réservations", "Chiffre d’affaires (DH)", "Commissions (DH)", "Ouvertures du lien"],
    ...rows.map((p) => [p.rank, p.name, roles[p.role], p.code, p.count, decimal(p.turnover), decimal(p.commissions), p.clicks]),
  ]);
}

const columns = [
  { label: "Référence", x: 0, width: 56 },
  { label: "Appartement", x: 60, width: 98 },
  { label: "Séjour", x: 162, width: 118 },
  { label: "Montant", x: 282, width: 56, align: "right" },
  { label: "Taux", x: 340, width: 44, align: "right" },
  { label: "Commission", x: 386, width: 62, align: "right" },
  { label: "État", x: 456, width: 43 },
];

async function toPdf(person, filter, all, lines, payments) {
  const { doc, write, wrap, rule, logo, close } = openPdf({ title: `Relevé de commissions, ${person.name}`, subject: scopeOf(filter, all) });
  const [left, wide, bottom] = [MARGIN, doc.page.width - 2 * MARGIN, doc.page.height - 64];
  let y = MARGIN;

  logo(left, y, 36);
  y += 64;
  write("Relevé de commissions", left, y, { font: "bold", size: 22 });
  y += 36;
  write(person.name, left, y, { font: "bold", size: 11, width: wide });
  y += 16;
  write(`Code ${person.code}`, left, y, { color: MUTED });
  y += 14;
  write(scopeOf(filter, all), left, y, { color: MUTED, width: wide });
  y += 14;
  write(`Établi le ${long(today())}`, left, y, { color: MUTED });
  y += 30;

  rule(y);
  y += 14;
  const paid = sumOf(lines, "paid");
  [["En attente", sumOf(lines, "pending")], ["Acquis", sumOf(lines, "due") + paid], paid && ["Dont payé", paid]].filter(Boolean).forEach(([label, amount], i) => {
    write(label, left + (i * wide) / 3, y, { color: MUTED });
    write(centimes(amount), left + (i * wide) / 3, y + 14, { font: "bold", size: 15, width: wide / 3 - 12 });
  });
  y += 46;
  rule(y);
  y += 30;

  const head = () => {
    for (const { label, x, width, align } of columns) write(label, left + x, y, { size: 8, color: MUTED, width, align });
    y += 14;
    rule(y, "#111111");
    y += 9;
  };
  const room = (height, again) => {
    if (y + height <= bottom) return;
    doc.addPage();
    y = MARGIN;
    again?.();
  };

  write("Réservations", left, y, { font: "bold", size: 13.5 });
  y += 25;
  if (lines.length === 0) {
    write("Aucune réservation.", left, y, { color: MUTED });
    y += 24;
  } else head();
  for (const l of lines) {
    const extra = l.kind === "adjustment";
    room(30, head);
    const cells = [l.ref, l.apartment, formatRange(l.check_in, l.check_out, "fr-FR", { day: "numeric", month: "short", year: "numeric" }), extra ? "" : centimes(l.base), extra ? "" : rateText(l.rate_type, l.rate_value), centimes(earned(l)), stateOf(l)];
    cells.forEach((text, i) => {
      const { x, width, align } = columns[i];
      write(text, left + x, y, { size: 8.5, width, align, font: i === 5 ? "bold" : "text", color: l.state === "cancelled" ? MUTED : undefined });
    });
    if (extra) write(notes[l.note], left, y + 12, { size: 8, color: MUTED, width: wide });
    y += extra ? 27 : 16;
    rule(y);
    y += 8;
  }
  if (lines.length > 0) {
    room(24);
    write("Total des commissions", left, y + 2, { font: "bold" });
    write(centimes(earnedIn(lines)), left + columns[5].x - 60, y + 2, { font: "bold", width: columns[5].width + 60, align: "right" });
    y += 26;
  }

  if (payments.length > 0) {
    y += 22;
    room(80);
    write("Paiements", left, y, { font: "bold", size: 13.5 });
    y += 25;
    rule(y, "#111111");
    y += 9;
    for (const p of payments) {
      const means = meansOf(p);
      const refs = wrap(all.filter((l) => l.payment_id === p.id).map((l) => l.ref), wide - 226, { size: 8.5 });
      room(24 + 12 * Math.min(refs.length, 40));
      write(long(p.paid_on), left, y, { size: 8.5, width: 120 });
      write(centimes(p.amount), left + wide - 94, y, { font: "bold", size: 8.5, width: 94, align: "right" });
      if (means) {
        write(means, left + 126, y, { size: 8.5, width: wide - 226 });
        y += 12;
      }
      for (const line of refs) {
        room(12);
        write(line, left + 126, y, { size: 8.5, color: MUTED });
        y += 12;
      }
      if (!means && !refs.length) y += 12;
      y += 4;
      rule(y);
      y += 8;
    }
  }

  room(44);
  y += 16;
  write("Montants en dirhams marocains (MAD). La commission se calcule sur le prix du séjour, sans le ménage,", left, y, { size: 8, color: MUTED });
  write("au taux enregistré le jour de la réservation. Elle est acquise quand le séjour est terminé.", left, y + 11, { size: 8, color: MUTED });
  return close();
}

// The commissions of one person { id, name, code }, for Excel or as a PDF. Who may ask for it is checked by the caller.
export async function statement(person, query = {}) {
  const filter = readFilter(query);
  const [all, payments] = await Promise.all([commissionLines(person.id), paymentsTo(person.id)]);
  const lines = filterLines(all, filter);
  if (query.format !== "pdf") return toCsv(person, filter, all, lines);
  // Payments cover several bookings, so they are only listed when none has been filtered out by state or apartment
  const paid = filter.state || filter.apartment ? [] : payments.filter((p) => p.paid_on.startsWith(filter.period));
  return new Response(await toPdf(person, filter, all, lines, paid), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${fileName(person, filter)}.pdf"`, "Cache-Control": "no-store" },
  });
}
