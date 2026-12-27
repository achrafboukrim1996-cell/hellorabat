// Run by GitHub once a new version is online: asks for every photo of the public pages at each size, so the server
// makes them now and not while a visitor waits. Those already made are only sent again.
// Usage: node scripts/photos.mjs https://hellorabat.ma
const site = process.argv[2];
const start = Date.now();
const seconds = () => Math.round((Date.now() - start) / 1000);

async function read(path) {
  const res = await fetch(site + path);
  if (!res.ok) throw new Error(`${path} answers ${res.status}`);
  return res.text();
}

// The photos are the same in the four languages
const pages = [...(await read("/sitemap.xml")).matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => new URL(url).pathname).filter((path) => !/^\/(en|es|ar)(\/|$)/.test(path));
const photos = new Set();
for (const page of pages) {
  for (const [url] of (await read(page)).matchAll(/\/_next\/image\?url=[^"\s,\\]+/g)) photos.add(url.replaceAll("&amp;", "&"));
}

// Two at a time, to leave the server free for the visitors
const waiting = [...photos];
let failed = 0;
await Promise.all([1, 2].map(async () => {
  while (waiting.length && seconds() < 300) {
    const res = await fetch(site + waiting.shift(), { headers: { accept: "image/webp" } }).catch(() => null);
    if (!res?.ok) failed++;
    await res?.arrayBuffer().catch(() => {});
  }
}));
console.log(`${pages.length} pages, ${photos.size - waiting.length - failed} photos of ${photos.size} ready in ${seconds()} s`);
if (!photos.size || failed) process.exitCode = 1;
