import { openLink } from "@/lib/server/referral";

const robots = /bot|crawl|spider|facebookexternalhit|meta-external|skypeuri|^whatsapp/i;

// Where a link leads: /r/CODE to the home page, /r/CODE/apartment to that apartment, and ?ref=CODE to the page it was on (see next.config.mjs).
// The code is remembered, then the visitor lands on the normal address.
function landing(slug, query) {
  if (slug) return `/appartements/${encodeURIComponent(slug)}`;
  // Always a page of this site, whatever somebody writes in the address
  const asked = query.get("vers") ?? "/";
  const path = URL.canParse(asked, "http://site") ? `/${new URL(asked, "http://site").pathname.replace(/^\/+/, "")}` : "/";
  for (const name of ["ref", "vers"]) query.delete(name);
  return query.size ? `${path}?${query}` : path;
}

export async function GET(request, { params }) {
  const [code, slug] = (await params).path;
  const { headers, method } = request;
  await openLink(code, method === "HEAD" || robots.test(headers.get("user-agent") ?? "") || /prefetch/.test(headers.get("sec-purpose") ?? headers.get("purpose") ?? ""));
  return new Response(null, { status: 307, headers: { Location: landing(slug, new URL(request.url).searchParams), "Cache-Control": "no-store" } });
}
