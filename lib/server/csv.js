// Semicolons and a byte order mark, so Excel in French opens the file correctly.
function cell(value) {
  let text = String(value ?? "");
  // A cell typed by a visitor must never run as a formula
  if (/^[=+\-@\t\r]/.test(text) && !/^[+-]?[\d\s.,]+$/.test(text)) text = `'${text}`;
  return /[";\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export const csv = (name, rows) =>
  new Response(`\ufeff${rows.map((row) => row.map(cell).join(";")).join("\r\n")}\r\n`, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}.csv"`, "Cache-Control": "no-store" },
  });
