import qrcode from "qrcode-generator";

const QUIET = 4; // the white frame that phones need around the code, in squares

// Drawn by the site itself, so the link of an affiliate is never sent to somebody else's.
// Gives the side of the whole square and the path of the dark parts, for an <svg>.
export function qrPath(text) {
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  const n = qr.getModuleCount();
  let path = "";
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      let run = 0;
      while (x + run < n && qr.isDark(y, x + run)) run++;
      if (run) path += `M${x + QUIET} ${y + QUIET}h${run}v1h-${run}z`;
      x += run;
    }
  }
  return { size: n + 2 * QUIET, path };
}

export async function qrPng(text) {
  const { default: sharp } = await import("sharp");
  const { size, path } = qrPath(text);
  const side = size * 24; // whole pixels for every square, large enough to print
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${side}" height="${side}" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="#fff"/><path d="${path}" fill="#111"/></svg>`;
  return sharp(Buffer.from(svg)).png({ palette: true }).toBuffer();
}
