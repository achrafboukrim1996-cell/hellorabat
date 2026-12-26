import path from "node:path";
import PDFDocument from "pdfkit";
import { full } from "../logo";

const fonts = { text: "InstrumentSans-400", bold: "InstrumentSans-600", title: "CormorantGaramond-600", arabic: "IBMPlexSansArabic-400" };
export const INK = "#111111", MUTED = "#626262", LINE = "#d9d9d9";
export const MARGIN = 48;
const RISE = 0.97; // top of a line to the foot of its letters, for a font size of 1, so every font stands on the same line
const GAP = 0.27; // a space between two pieces, for a font size of 1

const ARABIC = /[\u0600-\u06ff\u0750-\u077f]/;

// The document draws from left to right. A name in Arabic is cut into pieces, placed from the last one to the first, so its words and numbers read in the right order.
const pieces = (text, font) =>
  ARABIC.test(text)
    ? text.split(/([\u0600-\u06ff\u0750-\u077f]+(?:\s+[\u0600-\u06ff\u0750-\u077f]+)*)/).map((t) => t.trim()).filter(Boolean).reverse().map((t) => [t, ARABIC.test(t) ? "arabic" : font])
    : [[text, font]];

// An A4 page in the style of the site. `write` never goes to the next line: what does not fit ends with an ellipsis.
export function openPdf({ title, subject }) {
  const doc = new PDFDocument({ size: "A4", margin: MARGIN, bufferPages: true, lang: "fr-FR", displayTitle: true, font: null, info: { Title: title, Subject: subject, Author: "HelloRabat", Creator: "HelloRabat" } });
  for (const [name, file] of Object.entries(fonts)) doc.registerFont(name, path.join(process.cwd(), "lib", "server", "fonts", `${file}.ttf`));
  // The fonts have no narrow spaces, which French puts inside numbers and around dashes
  const clean = (text) => String(text).replace(/[\u2000-\u200a\u202f]/g, "\u00a0").replace(/[\u0000-\u001f\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "");
  const measure = ([text, font], size) => doc.font(font).fontSize(size).widthOfString(text, { features: [] });

  const wide = (text, { font = "text", size = 9.5 } = {}) => pieces(text, font).reduce((sum, p, i) => sum + measure(p, size) + (i ? size * GAP : 0), 0);

  function write(value, x, y, { width = Infinity, font = "text", size = 9.5, color = INK, align = "left" } = {}) {
    const look = { font, size };
    let text = clean(value);
    if (wide(text, look) > width) {
      while (text && wide(`${text}…`, look) > width) text = text.slice(0, -1);
      text = `${text.trimEnd()}…`;
    }
    let left = align === "right" ? x + width - wide(text, look) : x;
    for (const piece of pieces(text, font)) {
      const length = measure(piece, size);
      doc.fillColor(color).text(piece[0], left, y + size * RISE, { lineBreak: false, features: [], baseline: "alphabetic" });
      left += length + size * GAP;
    }
  }
  const rule = (y, color = LINE) => doc.moveTo(MARGIN, y).lineTo(doc.page.width - MARGIN, y).lineWidth(0.6).strokeColor(color).stroke();

  // Cuts a list, as "a, b, c", into lines that fit
  const wrap = (items, width, look) => items.reduce((lines, item) => {
    const longer = lines.length ? `${lines.at(-1)}, ${item}` : item;
    return lines.length && wide(longer, look) > width ? [...lines.slice(0, -1), `${lines.at(-1)},`, item] : [...lines.slice(0, -1), longer];
  }, []);

  function logo(x, y, height) {
    doc.save().translate(x, y).scale(height / 704).translate(-175, -258).lineJoin("round").strokeColor(INK);
    for (const [width, path] of [[16, full.heavy], [8.4, full.fine], [11.5, full.bands], [13, full.ring]]) doc.lineWidth(width).path(path).stroke();
    doc.restore();
    write("HelloRabat", x + height * 1.22, y + height * 0.3, { font: "bold", size: height * 0.52 });
  }

  function close() {
    const { count } = doc.bufferedPageRange();
    for (let i = 0; i < count; i++) {
      doc.switchToPage(i);
      doc.page.margins.bottom = 0; // else writing this low would start a new page
      write("HelloRabat", MARGIN, doc.page.height - 36, { size: 8, color: MUTED });
      write(`Page ${i + 1} sur ${count}`, MARGIN, doc.page.height - 36, { size: 8, color: MUTED, width: doc.page.width - 2 * MARGIN, align: "right" });
    }
    return new Promise((resolve, reject) => {
      const parts = [];
      doc.on("data", (part) => parts.push(part)).on("end", () => resolve(Buffer.concat(parts))).on("error", reject);
      doc.end();
    });
  }
  return { doc, write, wrap, rule, logo, close };
}
