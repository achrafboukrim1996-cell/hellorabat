import fs from "node:fs";
import path from "node:path";

// The e-mails designed for the site are in lib/emails, one .html and one .txt each. Their holes are written {{name}}.
const folder = path.join(process.cwd(), "lib", "emails");
const files = new Map();
function read(name) {
  if (!files.has(name)) files.set(name, fs.readFileSync(path.join(folder, name), "utf8").replace(/\r\n/g, "\n"));
  return files.get(name);
}

const HOLE = /\{\{(\w+)\}\}/g;
const holes = (text) => [...text.matchAll(HOLE)].map((m) => m[1]);
const escape = (value) => value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`).replace(/\r?\n/g, "<br>");

// What goes away when there is nothing to write in it: the preview, a line of the table, a framed text, a button
const removable = /^<div style="display:none|^<tr><td class="lb"|bgcolor="#f5f0ec"|class="bw"/;

function cutHtml(html, empty) {
  const kept = [];
  for (const line of html.split("\n")) {
    if (removable.test(line) && holes(line).some(empty)) continue;
    // The first line of a table has no rule above it
    kept.push(line.startsWith('<tr><td class="lb"') && !kept.at(-1).startsWith("<tr>") ? line.replaceAll("border-top:1px solid #e8e3df;", "") : line);
  }
  return kept.join("\n").replace(/<table[^>]*>\n<\/table>\n/g, "");
}

const cutText = (text, empty) =>
  text.split("\n\n").map((part) => {
    if (/^[^\n]+\n\{\{\w+\}\}$/.test(part) && holes(part).some(empty)) return "";
    return part.split("\n").filter((line) => !(/: \{\{\w+\}\}$/.test(line) && holes(line).some(empty))).join("\n");
  }).filter(Boolean).join("\n\n");

// Gives { subject, html, text }. An empty value takes its line away. A value that nobody gave, or that a sentence
// cannot do without, stops everything: better no e-mail than one with a hole in it.
export function compose(name, lang, values) {
  const { file, subject } = JSON.parse(read("manifest.json"))[name][lang];
  const empty = (key) => values[key] === "" || values[key] === null;
  const fill = (text, write) => {
    // "Bonjour," and "HelloRabat" read well alone
    const ready = text.replace(/ \{\{first_name\}\}/g, (m) => (empty("first_name") ? "" : m)).replace(/, \{\{company_address\}\}/g, (m) => (empty("company_address") ? "" : m));
    return ready.replace(HOLE, (_, key) => {
      if (values[key] === undefined || empty(key)) throw new Error(`${name}: nothing to write for ${key}`);
      return write(String(values[key]));
    });
  };
  // "de avril 2027" and "1 réservations" are the only words that depend on what goes in the hole
  const tidy = (text) => text.replace(/\bde (?=(?:avril|août|octobre) \d{4})/g, "d’").replace(/\b([01]) réservations/g, "$1 réservation");
  return {
    subject: tidy(fill(subject, String).replace(/\s+/g, " ")),
    html: tidy(fill(cutHtml(read(`${file}.html`), empty), escape)),
    text: tidy(fill(cutText(read(`${file}.txt`), empty), String)),
  };
}
