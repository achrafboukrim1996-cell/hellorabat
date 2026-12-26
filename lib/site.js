export const site = {
  name: "HelloRabat",

  // Public address, e.g. "https://www.example.com". Used for search engines, link previews and the links in e-mails.
  url: "",
};

export const siteUrl =
  site.url ||
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");

// The agency that made the site, named at the bottom of every page
export const maker = { name: "Next Solutions Agency", url: "https://nextsolutionsagency.com/" };
