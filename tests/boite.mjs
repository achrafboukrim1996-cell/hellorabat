// A mailbox on this computer: what the site sends in a test arrives here, and nowhere else.
import net from "node:net";
import { after } from "node:test";

const unquote = (s) => Buffer.from(s.replace(/=\r\n/g, "").replace(/=([0-9A-F]{2})/g, (_, h) => String.fromCharCode(parseInt(h, 16))), "latin1").toString("utf8");
export const plain = (s) => s.replace(/[\u00a0\u202f]/g, " ");
const words = (s) => s.replace(/\r\n\s+/g, " ").replace(/\?=\s+=\?/g, "?==?").replace(/=\?utf-8\?([bq])\?(.*?)\?=/gi, (_, kind, v) => (/b/i.test(kind) ? Buffer.from(v, "base64").toString("utf8") : unquote(v.replace(/_/g, " "))));

function split(raw) {
  const at = raw.indexOf("\r\n\r\n");
  return [raw.slice(0, at), raw.slice(at + 4)];
}
const decode = (head, body) => plain(/encoding: base64/i.test(head) ? Buffer.from(body, "base64").toString("utf8") : unquote(body)).replace(/\r\n/g, "\n").trim();

function read(to, raw) {
  const [head, body] = split(raw);
  const edge = /boundary="([^"]+)"/i.exec(head)?.[1];
  const parts = edge ? body.split(`--${edge}`).slice(1, -1).map((p) => split(p.replace(/^\r\n/, ""))) : [[head, body]];
  const part = (type) => parts.find(([h]) => new RegExp(`Content-Type: ${type}`, "i").test(h));
  return {
    to,
    replyTo: /^Reply-To: (.*)$/im.exec(head)?.[1],
    subject: plain(words(/\r\nSubject: ([\s\S]*?)(?=\r\n\S|$)/i.exec(head)[1])),
    text: decode(...part("text/plain")),
    html: part("text/html") ? decode(...part("text/html")) : "",
  };
}

let box = [];
let refusal = "";
const server = net.createServer((socket) => {
  let [waiting, to, inside] = ["", [], false];
  socket.on("error", () => {}).write("220 test\r\n");
  socket.on("data", (data) => {
    waiting += data.toString("utf8");
    for (;;) {
      const end = waiting.indexOf(inside ? "\r\n.\r\n" : "\r\n");
      if (end < 0) return;
      const part = waiting.slice(0, end);
      waiting = waiting.slice(end + (inside ? 5 : 2));
      if (inside) box.push(read(to.join(), part.replace(/\r\n\.\./g, "\r\n.")));
      else if (/^RCPT/i.test(part) && refusal) {
        socket.write(`${refusal}\r\n`);
        continue;
      } else if (/^RCPT/i.test(part)) to.push(/<(.*?)>/.exec(part)[1]);
      if (inside) [to, inside] = [[], false];
      else inside = /^DATA/i.test(part);
      if (/^QUIT/i.test(part)) return socket.end("221 bye\r\n");
      socket.write(inside ? "354 go\r\n" : "250 ok\r\n");
    }
  });
});
await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
after(() => server.close());

export const smtp = `smtp://127.0.0.1:${server.address().port}`;
// "550 No such user" is what a mail server answers for an address that does not exist
export const refuse = (answer = "") => (refusal = answer);

// What the site does once it has answered
let jobs = [];
globalThis.testAfter = (work) => jobs.push(work());

// Every e-mail since the last call, in the order of the addresses
export async function sent() {
  await Promise.all(jobs.splice(0));
  return box.splice(0).sort((a, b) => a.to.localeCompare(b.to) || a.subject.localeCompare(b.subject));
}
export function openBox() {
  Object.assign(process.env, { SMTP_URL: smtp, MAIL_FROM: "HelloRabat <site@test.local>" });
  jobs = [];
  box = [];
  refuse();
}
