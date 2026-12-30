// The address of the real site, given when its version is built
const site = process.env.NEXT_PUBLIC_SITE_URL;

/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["nodemailer", "heic-decode", "pdfkit"],
  // The host stops the site when nobody visits it: a page is loaded when it is asked for, so the site starts again faster
  experimental: {
    preloadEntriesOnStart: false,
    inlineCss: true, // the styles come inside the page: the first image shows one round trip earlier
    staleTimes: { static: 30 }, // a page prepared for a click (PageLink) is asked for again after 30 seconds: prices and dates stay right
  },
  images: {
    qualities: [75],
    // Few sizes: each one is made by the server the first time it is asked for
    deviceSizes: [420, 640, 828, 1280, 1920, 2560],
    imageSizes: [96, 128, 256, 384],
    minimumCacheTTL: 2678400, // 31 days, the photos never change under the same name
    localPatterns: [{ pathname: "/photos/**", search: "" }, { pathname: "/images/**", search: "" }, { pathname: "/_next/static/media/**", search: "" }],
  },
  redirects: async () => [
    // One address only: with "www", the same person would have to log in a second time
    ...(site ? [{ source: "/:path*", has: [{ type: "host", value: `www.${new URL(site).host}` }], destination: `${site}/:path*`, permanent: true }] : []),
    // The link of an affiliate, ?ref=CODE on any page: /r/CODE remembers who sent the visitor, then opens that page without it
    { source: "/:page((?!r/|gestion|api/|_next/).*)", has: [{ type: "query", key: "ref", value: "(?<code>[\\w-]{1,40})" }], destination: "/r/:code?vers=/:page", permanent: false },
    { source: "/favicon.ico", destination: "/icon.svg", permanent: false },
    // The page of the first version of the site, when there was a single apartment
    { source: "/appartement", destination: "/appartements/le-secret", permanent: false },
    { source: "/:lang(en|es|ar)/appartement", destination: "/:lang/appartements/le-secret", permanent: false },
  ],
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      ],
    },
    // The font of the e-mails, read from a mailbox
    { source: "/emails/:file", headers: [{ key: "Access-Control-Allow-Origin", value: "*" }, { key: "Cache-Control", value: "public, max-age=604800" }] },
    // Their address holds a secret
    ...["/reservation/:path*", "/confirmer", "/mot-de-passe"].flatMap((source) => [source, `/:lang(en|es|ar)${source}`]).map((source) => ({ source, headers: [{ key: "Referrer-Policy", value: "no-referrer" }] })),
  ],
};
export default nextConfig;
