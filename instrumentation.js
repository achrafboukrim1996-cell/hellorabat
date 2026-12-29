// Run once when the site starts.
// The address is set only when the version for the real site is built (.github/workflows/site.yml).
const site = process.env.NEXT_PUBLIC_SITE_URL;

export function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    // The host stops a site that nobody visits for a few minutes, and the next visitor waits while it starts again:
    // the site calls its own address every two minutes to stay awake.
    const call = () => fetch(`${site}/robots.txt`, { cache: "no-store", signal: AbortSignal.timeout(30000) }).then((res) => res.arrayBuffer()).catch(() => {});
    if (site) setInterval(call, 120000).unref();

    // The copy of the day. Not in the first seconds: they are for the visitor who is waiting.
    const copy = () => import("./lib/server/backup").then(({ dailyCopy }) => dailyCopy()).catch((error) => console.error("Backup:", error.message));
    setTimeout(copy, 20000).unref();
    setInterval(copy, 1800000).unref();

    // The e-mails of the day, and those that could not leave
    const mails = () => import("./lib/server/agenda").then(({ sendDue }) => sendDue()).catch((error) => console.error("E-mails:", error.message));
    setTimeout(mails, 40000).unref();
    setInterval(mails, 600000).unref();
  }
}
