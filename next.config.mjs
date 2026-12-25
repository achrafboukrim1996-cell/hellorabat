/** @type {import('next').NextConfig} */
const nextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["nodemailer", "heic-decode"],
  images: {
    qualities: [75],
    deviceSizes: [420, 640, 828, 1080, 1280, 1600, 1920, 2560],
    minimumCacheTTL: 2678400, // 31 days, the photos never change under the same name
    localPatterns: [{ pathname: "/photos/**", search: "" }, { pathname: "/images/**", search: "" }, { pathname: "/_next/static/media/**", search: "" }],
  },
  redirects: async () => [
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
    // Their address holds a secret
    ...["/reservation/:path*", "/confirmer", "/mot-de-passe"].flatMap((source) => [source, `/:lang(en|es|ar)${source}`]).map((source) => ({ source, headers: [{ key: "Referrer-Policy", value: "no-referrer" }] })),
  ],
};
export default nextConfig;
