// Started by cPanel (Setup Node.js App). On a computer, use "npm run dev" or "npm start".
const { readdirSync, readFileSync } = require("node:fs");
const { createServer } = require("node:http");
const path = require("node:path");
const next = require("next");

// Scripts, styles and fonts keep the same content under the same name. They are read once, then sent from memory as
// scripts/brotli.mjs compressed them. Anything else, or a browser without Brotli, goes through Next.js.
const types = { ".js": "application/javascript; charset=UTF-8", ".css": "text/css; charset=UTF-8", ".woff2": "font/woff2" };
const folder = path.join(__dirname, ".next", "static");
const files = new Map();
for (const name of readdirSync(folder, { recursive: true })) {
  if (!/\.(br|woff2)$/.test(name)) continue;
  const address = `/_next/static/${name.replaceAll("\\", "/").replace(/\.br$/, "")}`;
  files.set(address, { from: path.join(folder, name), type: types[path.extname(address)], brotli: name.endsWith(".br") });
}

function sendFile(req, res) {
  if (req.method !== "GET" || !req.url.startsWith("/_next/static/")) return false;
  try {
    const file = files.get(decodeURIComponent(req.url.split("?")[0]));
    if (!file || (file.brotli && !/\bbr\b/.test(req.headers["accept-encoding"] ?? ""))) return false;
    file.body ??= readFileSync(file.from);
    res.writeHead(200, {
      "Content-Type": file.type,
      "Content-Length": file.body.length,
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      ...(file.brotli && { "Content-Encoding": "br", Vary: "Accept-Encoding" }),
    });
    res.end(file.body);
    return true;
  } catch {
    return false; // a badly written address, or a file replaced by a new version
  }
}

const app = next({ dev: false, dir: __dirname });
app.prepare().then(() => {
  const handle = app.getRequestHandler();
  createServer((req, res) => sendFile(req, res) || handle(req, res)).listen(process.env.PORT || 3000);
});
