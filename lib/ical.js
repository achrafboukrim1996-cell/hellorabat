import { addDays, isDate } from "./dates";

const dateOf = (value) => {
  const m = /^(\d{4})(\d{2})(\d{2})/.exec(value);
  const date = m && `${m[1]}-${m[2]}-${m[3]}`;
  return isDate(date) ? date : null;
};

// Turns a calendar feed into sorted [first night, day it is free again) pairs.
export function parseIcal(text) {
  const lines = text.replace(/\r\n?/g, "\n").replace(/\n[ \t]/g, "").split("\n");
  const ranges = [];
  let event = null;

  for (const line of lines) {
    if (line === "BEGIN:VEVENT") event = {};
    else if (line === "END:VEVENT") {
      if (event?.start && event.status !== "CANCELLED") {
        ranges.push([event.start, event.end > event.start ? event.end : addDays(event.start, 1)]);
      }
      event = null;
    } else if (event) {
      const m = /^(DTSTART|DTEND|STATUS)(?:;[^:]*)?:(.+)$/.exec(line);
      if (m?.[1] === "DTSTART") event.start = dateOf(m[2]);
      if (m?.[1] === "DTEND") event.end = dateOf(m[2]);
      if (m?.[1] === "STATUS") event.status = m[2].trim();
    }
  }

  ranges.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const merged = [];
  for (const [start, end] of ranges) {
    const last = merged[merged.length - 1];
    if (last && start <= last[1]) last[1] = end > last[1] ? end : last[1];
    else merged.push([start, end]);
  }
  return merged;
}

export const isTaken = (blocked, night) => blocked.some(([start, end]) => night >= start && night < end);
export const isFree = (blocked, from, to) => !blocked.some(([start, end]) => from < end && to > start);
