// Started by cPanel (Setup Node.js App). On a computer, use "npm run dev" or "npm start".
const { createServer } = require("node:http");
const next = require("next");

const app = next({ dev: false, dir: __dirname });
app.prepare().then(() => {
  const handle = app.getRequestHandler();
  createServer((req, res) => handle(req, res)).listen(process.env.PORT || 3000);
});
