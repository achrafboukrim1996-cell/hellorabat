// Dates travel as "YYYY-MM-DD" and are computed in UTC, so a clock change never adds or drops a night.
const DAY = 86400000;
const toMs = (date) => Date.parse(`${date}T00:00:00Z`);
const toDate = (ms) => new Date(ms).toISOString().slice(0, 10);

export function isDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const ms = toMs(value);
  return !Number.isNaN(ms) && toDate(ms) === value;
}

export const addDays = (date, n) => toDate(toMs(date) + n * DAY);
export const nightsBetween = (from, to) => Math.round((toMs(to) - toMs(from)) / DAY);

export function addMonths(date, n) {
  const [y, m, d] = date.split("-").map(Number);
  const lastDay = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
  return toDate(Date.UTC(y, m - 1 + n, Math.min(d, lastDay)));
}

export const daysInMonth = (month) => Number(addDays(addMonths(`${month}-01`, 1), -1).slice(8));

// Monday = 0
export const weekday = (date) => (new Date(toMs(date)).getUTCDay() + 6) % 7;

// Today in Rabat, wherever the visitor is
export function today() {
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: "Africa/Casablanca", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const get = (type) => parts.find((p) => p.type === type).value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}

export const hourInRabat = () => Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Africa/Casablanca", hour: "2-digit", hourCycle: "h23" }).format(new Date()));

export const formatDate = (date, locale, options) => new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" }).format(toMs(date));
export const formatRange = (from, to, locale, options) => new Intl.DateTimeFormat(locale, { ...options, timeZone: "UTC" }).formatRange(toMs(from), toMs(to));
