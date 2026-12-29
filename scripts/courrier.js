// Run on the server by GitHub (.github/workflows/courrier.yml), from the folder of the site.
// With SMTP_ENCODED, tries that password first and writes it in .env.local only if the mail server accepts it.
// Without it, tries the settings already there and changes nothing.
// The log is public: never print a password, a path or the content of the mailbox.
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const ADDRESS = "contact@hellorabat.ma";
const FILE = ".env.local"; // outside public_html, and never replaced by an update (scripts/serveur.sh)
const OURS = /^\s*(?:export\s+)?(?:SMTP_URL|MAIL_FROM)\s*=/;

const encoded = process.env.SMTP_ENCODED ?? "";
delete process.env.SMTP_ENCODED;
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const run = (command, ...args) => execFileSync(command, args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], timeout: 90000 });
const namesIn = (text) => [...text.matchAll(/^\s*(?:export\s+)?([A-Z_]\w*)\s*=/gim)].map((m) => m[1]);

// What the site itself would read, the variables of cPanel first
const silent = { info() {}, error() {} };
const read = () => {
  const { SMTP_URL, MAIL_FROM } = require("@next/env").loadEnvConfig(process.cwd(), false, silent, true).combinedEnv;
  return { SMTP_URL, MAIL_FROM };
};

function hiderOf(url) {
  let words = [];
  try {
    const { username, password } = new URL(url);
    const [user, plain] = [username, password].map(decodeURIComponent);
    words = [password, plain, Buffer.from(`\0${user}\0${plain}`).toString("base64"), Buffer.from(plain).toString("base64")];
  } catch {
    words = [url];
  }
  return (text) => words.filter(Boolean).reduce((s, word) => s.split(word).join("[hidden]"), String(text));
}

// The names of the variables set in cPanel, never their values
function cpanelNames() {
  try {
    const find = (o) => (o && typeof o === "object" ? (o[path.basename(process.cwd())]?.env_vars ?? Object.values(o).map(find).find(Boolean)) : undefined);
    return Object.keys(find(JSON.parse(run("cloudlinux-selector", "get", "--json", "--interpreter", "nodejs"))) ?? {});
  } catch {
    return null;
  }
}

async function send({ SMTP_URL, MAIL_FROM }) {
  const hide = hiderOf(SMTP_URL);
  const subject = `Essai des e-mails du site ${Date.now().toString(36)}`;
  try {
    const transport = require("nodemailer").createTransport(SMTP_URL, { connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 12000 });
    const { accepted, response } = await transport.sendMail({ from: MAIL_FROM, to: ADDRESS, subject, text: "Ceci est un essai. Si vous lisez ce message, les e-mails du site partent bien." });
    console.log(`Accepted by the mail server for ${accepted.join(", ")}: ${hide(response)}`);
    return subject;
  } catch (error) {
    console.log(`NOT SENT: ${error.code ?? ""} ${error.responseCode ?? ""} ${hide(error.message)}`);
    return null;
  }
}

// Only looks for the subject of the test, in the messages that have just arrived
async function arrived(subject, since) {
  const [name, domain] = ADDRESS.split("@");
  for (let i = 0; i < 10; i++) {
    for (const box of ["new", "cur"]) {
      const dir = path.join(os.homedir(), "mail", domain, name, box);
      const recent = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => fs.statSync(path.join(dir, f), { throwIfNoEntry: false })?.mtimeMs > since - 5000) : [];
      if (recent.some((f) => fs.readFileSync(path.join(dir, f), "utf8").includes(subject))) return true;
    }
    await wait(2000);
  }
  return false;
}

(async () => {
  const before = fs.existsSync(FILE) ? fs.readFileSync(FILE, "utf8") : "";
  const cpanel = cpanelNames();
  console.log(`Variables in ${FILE}: ${namesIn(before).join(", ") || "none"}`);
  console.log(`Variables in cPanel: ${cpanel ? cpanel.join(", ") || "none" : "could not be read"}`);

  const wanted = { SMTP_URL: `smtps://contact%40hellorabat.ma:${encoded}@mercury.capconnect.com:465`, MAIL_FROM: `HelloRabat <${ADDRESS}>` };
  const settings = encoded ? wanted : read();
  if (!settings.SMTP_URL || !settings.MAIL_FROM) return console.log("There are no mail settings on the server"), 1;

  const since = Date.now();
  const subject = await send(settings);
  if (!subject) return console.log("Nothing was changed on the server"), 1;
  console.log((await arrived(subject, since)) ? "The test has arrived in the mailbox" : "The test was accepted, but is not in the mailbox yet");
  if (!encoded) return console.log("Nothing was changed on the server"), 0;

  const kept = before.split(/\r?\n/).filter((line) => !OURS.test(line)).join("\n").trimEnd();
  const text = `${kept && `${kept}\n`}SMTP_URL=${wanted.SMTP_URL}\nMAIL_FROM="${wanted.MAIL_FROM}"\n`;
  if (text === before) return console.log("These settings were already there, nothing was changed"), 0;
  fs.rmSync(`${FILE}.new`, { force: true });
  fs.writeFileSync(`${FILE}.new`, text, { mode: 0o600 });
  fs.renameSync(`${FILE}.new`, FILE);
  const now = read();
  if (now.SMTP_URL !== wanted.SMTP_URL || now.MAIL_FROM !== wanted.MAIL_FROM) {
    if (before) fs.writeFileSync(FILE, before, { mode: 0o600 });
    else fs.rmSync(FILE);
    return console.log("The site would not read these settings (another value in cPanel?): the file was put back as it was"), 1;
  }
  console.log(`Written in ${FILE}: SMTP_URL, MAIL_FROM. Kept: ${namesIn(kept).join(", ") || "nothing else was there"}`);

  fs.mkdirSync("tmp", { recursive: true });
  fs.writeFileSync("tmp/restart.txt", "");
  try {
    run("cloudlinux-selector", "restart", "--json", "--interpreter", "nodejs", "--app-root", path.basename(process.cwd()));
    console.log("The site was restarted");
  } catch {
    console.log("The restart command failed, the server will restart the site by itself");
  }
  return 0;
})().then((code) => process.exit(code), (error) => { console.log(`FAILED: ${error.code ?? error.name}`); process.exit(1); });
