// Run once when the site starts. The host stops a site that nobody visits for a few minutes, and the next visitor
// waits while it starts again: the site calls its own address every two minutes to stay awake.
// The address is set only when the version for the real site is built (.github/workflows/site.yml).
const site = process.env.NEXT_PUBLIC_SITE_URL;

export function register() {
  if (!site || process.env.NEXT_RUNTIME !== "nodejs") return;
  const call = () => fetch(`${site}/robots.txt`, { cache: "no-store", signal: AbortSignal.timeout(30000) }).then((res) => res.arrayBuffer()).catch(() => {});
  setInterval(call, 120000).unref();
}
