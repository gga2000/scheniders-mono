import { NextRequest, NextResponse } from "next/server";
import {
  AD_ATTRIBUTION_COOKIE,
  parseAdUrlParams,
  serializeAdAttribution,
} from "@scheniders/shared/ad-attribution";
import { isLookShopSlug, shopOfTriedSlug } from "@scheniders/shared/look-shop";
import {
  extractSlug,
  isDeploymentHost,
  legacyStoreSlug,
  storefrontLegacyRootDomains,
  storefrontRootDomain,
  storeKeyFromRequest,
} from "@/lib/store-host";
import { FIRST_SEEN_COOKIE, FIRST_VISIT_HEADER } from "@/lib/first-visit";
import { QUIET_VIEW_HEADER, QUIET_VIEW_PARAM } from "@/lib/quiet-view";
import { isPrivateLinkPath } from "@scheniders/shared/private-link";
import { isPieceCheckPath } from "@scheniders/shared/piece-check";
import { BOTID_ROUTE_PREFIX } from "@/lib/checkout-bot-paths";
import {
  FBC_COOKIE,
  FBP_COOKIE,
  META_COOKIE_MAX_AGE,
  metaCookieUpdates,
  randomFbpId,
} from "@/lib/meta-cookies";

const VISITOR_COOKIE = "sb_vid";
/** 1 year in seconds */
const VISITOR_MAX_AGE = 60 * 60 * 24 * 365;
/** 30 days in seconds — first-touch traffic source window */
const TRAFFIC_SOURCE_MAX_AGE = 60 * 60 * 24 * 30;
/** 30 days in seconds — last-touch ad window */
const AD_ATTRIBUTION_MAX_AGE = 60 * 60 * 24 * 30;

interface NewCookie {
  name: string;
  value: string;
  maxAge: number;
  path: "/";
  sameSite: "lax";
  secure: boolean;
  httpOnly?: true;
}

/**
 * The cookies this request lacks and the store's code reads in it: the stable
 * first-party visitor key (httpOnly, so only the server reads it) and Meta's
 * `_fbc` / `_fbp` as first-party server cookies (see lib/meta-cookies).
 */
function missingVisitorCookies(request: NextRequest): NewCookie[] {
  const shared = { path: "/", sameSite: "lax", secure: process.env.NODE_ENV === "production" } as const;
  const missing: NewCookie[] = metaCookieUpdates({
    fbclid: request.nextUrl.searchParams.get("fbclid"),
    fbc: request.cookies.get(FBC_COOKIE)?.value,
    fbp: request.cookies.get(FBP_COOKIE)?.value,
    nowMs: Date.now(),
    random: randomFbpId(),
  }).map(({ name, value }) => ({ name, value, maxAge: META_COOKIE_MAX_AGE, ...shared }));
  if (!request.cookies.has(VISITOR_COOKIE)) {
    missing.push({ name: VISITOR_COOKIE, value: crypto.randomUUID(), maxAge: VISITOR_MAX_AGE, httpOnly: true, ...shared });
  }
  return missing;
}

/**
 * When the visitor first came. Set with the answer to their first page; the
 * page itself learns that it is the first from FIRST_VISIT_HEADER, because
 * Next already shows a page the cookies its own answer sets.
 */
function ensureFirstSeenCookie(
  request: NextRequest,
  response: NextResponse,
): void {
  if (!request.cookies.has(FIRST_SEEN_COOKIE)) {
    response.cookies.set(FIRST_SEEN_COOKIE, Date.now().toString(), {
      maxAge: VISITOR_MAX_AGE,
      path: "/",
      sameSite: "lax",
      httpOnly: true,
    });
  }
}

/**
 * Buckets the UTM source / referrer into one of the known traffic-source
 * categories. Returns "direct" when no signal is present.
 */
function bucketsTrafficSource(
  url: URL,
  referer: string | null,
): "meta" | "tiktok" | "google" | "whatsapp" | "direct" {
  const raw = (url.searchParams.get("utm_source") ?? referer ?? "").toLowerCase();
  if (/facebook|fb|instagram|ig|meta/.test(raw)) return "meta";
  if (/tiktok|tt/.test(raw)) return "tiktok";
  if (/google|adwords|gads/.test(raw)) return "google";
  if (/whatsapp|wa/.test(raw)) return "whatsapp";
  return "direct";
}

/** First-touch traffic source: only recorded once (if absent). */
function ensureTrafficSourceCookie(
  request: NextRequest,
  response: NextResponse,
): void {
  if (!request.cookies.has("sb_src")) {
    const source = bucketsTrafficSource(
      request.nextUrl,
      request.headers.get("referer"),
    );
    response.cookies.set("sb_src", source, {
      maxAge: TRAFFIC_SOURCE_MAX_AGE,
      path: "/",
      sameSite: "lax",
      httpOnly: true,
    });
  }
}

/**
 * Last-touch ad click: the latest landing URL that carries ad parameters
 * (utm_*, fbclid) replaces the stored one, so the order is credited to the ad
 * the buyer last clicked. Organic visits leave the cookie alone.
 */
function recordAdAttributionCookie(
  request: NextRequest,
  response: NextResponse,
): void {
  const attribution = parseAdUrlParams(request.nextUrl.searchParams);
  if (!attribution) return;
  response.cookies.set(AD_ATTRIBUTION_COOKIE, serializeAdAttribution(attribution), {
    maxAge: AD_ATTRIBUTION_MAX_AGE,
    path: "/",
    sameSite: "lax",
    httpOnly: true,
  });
}

const ROOT_DOMAIN = storefrontRootDomain();
/** No subdomains on a local root (localhost:3001), so stores use /s/<slug>. */
const ROOT_IS_LOCAL = ROOT_DOMAIN.startsWith("localhost");
/** Roots stores used to live under (`<slug>.scheniders.com`). */
const LEGACY_ROOTS = storefrontLegacyRootDomains(ROOT_DOMAIN);
/** A slug that is a valid single DNS label. */
const SUBDOMAIN_SLUG = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;

/**
 * Per-tenant documents served from a store's own root, which happen to carry
 * a file extension. Everything else with a dot in it is a static asset.
 */
const TENANT_ROOT_FILES: ReadonlySet<string> = new Set([
  "/manifest.webmanifest",
  "/sitemap.xml",
]);

/** Where a store's link-preview pictures live (lib/share-picture). */
const SHARE_PICTURE_PATH = "/share-picture/";

/**
 * A store's documents and pictures, fetched by browsers and crawlers and never
 * a visit. They carry no visitor cookies: an answer with a Set-Cookie is never
 * kept by the CDN, so each ask for one ran the function and the database.
 */
function isStoreFile(storePagePath: string): boolean {
  return TENANT_ROOT_FILES.has(storePagePath) || storePagePath.startsWith(SHARE_PICTURE_PATH);
}

/**
 * The visitor's path and query as received, before any rewrite. A renamed
 * store's old link 308s to its new slug from inside the route
 * (route-guards requireStoreTenant), which only sees the `[tenant]` param;
 * this header lets it keep the rest of the URL, so a shared product link
 * lands on the same product. Always set by the proxy, so a client-sent
 * value never survives.
 */
const STORE_PATH_HEADER = "x-store-path";

/**
 * Fermi's own landing page (C2), a static document in public/landing. The
 * root domain's home serves it; its images, fonts and icons live under a
 * versioned folders (/landing/v4/, /landing/v5/) so they can be cached for good.
 */
const LANDING_PAGE = "/landing/index.html";

/**
 * Fermi's full features page, a static document in public/features served
 * at the root domain's /features. Its images and link preview live under a
 * versioned folder (/features/v1/) so they can be cached for good.
 */
const FEATURES_PAGE = "/features/index.html";

/**
 * "1" when the hub's live preview asked for a page view that tracks nothing,
 * and on every page walked to inside such a frame, whose links carry no flag:
 * only our own app may frame a store (next.config.ts), so whoever looks at a
 * framed one is its merchant. Also on a link only one customer was sent (an
 * address page, a basket): its URL holds the link's secret, and a pixel would
 * send that URL to an ad network. And in a preview shop, whose visitors are
 * merchants looking at a store look.
 */
function quietFlag(request: NextRequest, storeKey: string | null): string {
  return isLookShop(storeKey) ||
    request.nextUrl.searchParams.get(QUIET_VIEW_PARAM) === "1" ||
    request.headers.get("sec-fetch-dest") === "iframe" ||
    isPrivateLinkPath(request.nextUrl.pathname)
    ? "1"
    : "0";
}

/**
 * The one route that answers every call a preview shop's pages make. Those
 * shops are made of code only (lib/look-shops): the store's own routes would
 * look for them in the database.
 */
const LOOK_SHOP_API = "/api/look-shop";

/** Whether a `[tenant]` route key (a slug, or `__domain__<host>`) is a
 *  preview shop's. */
function isLookShop(storeKey: string | null): boolean {
  return storeKey !== null && isLookShopSlug(storeKey);
}

/** A preview shop, or a shop in a look its merchant is trying on, is there to
 *  be looked at, never to be found by a search. */
function keepOutOfSearch(storeKey: string | null, response: NextResponse): void {
  if (isLookShop(storeKey) || (storeKey !== null && shopOfTriedSlug(storeKey))) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow");
  }
}

/** The editor's preview route: `/_preview` and everything under it. */
function isPreviewPath(pathname: string): boolean {
  return pathname === "/_preview" || pathname.startsWith("/_preview/");
}

/**
 * A file Meta's crawler asks every store for (about 210 times a day) and no
 * store has. Answered with an empty 404: falling through, each ask rendered
 * the whole "page not found" page (20 KB).
 */
const META_CRAWLER_FILE = "/meta.json";

/**
 * Hands a shopper's request to the store with what its code reads: the base of
 * its links, the path as received, whether this view counts, whether it is the
 * visitor's first, and the visitor's cookies.
 *
 * New cookies go on the request BEFORE its headers are copied. A page sees the
 * answer's cookies anyway, a route handler sees only the request: without
 * this, whoever met the store through a creator's link (/o/<code>) had no
 * visitor key there and was never counted.
 */
function toStore(
  request: NextRequest,
  storeKey: string | null,
  storeBase: string,
  storePath: string,
  answer: (init: { request: { headers: Headers } }) => NextResponse,
): NextResponse {
  const cookies = missingVisitorCookies(request);
  for (const { name, value } of cookies) request.cookies.set(name, value);

  const headers = new Headers(request.headers);
  headers.set("x-store-base", storeBase);
  headers.set(STORE_PATH_HEADER, storePath);
  headers.set(QUIET_VIEW_HEADER, quietFlag(request, storeKey));
  headers.set(FIRST_VISIT_HEADER, request.cookies.has(FIRST_SEEN_COOKIE) ? "0" : "1");

  const response = answer({ request: { headers } });
  if (isStoreFile(request.nextUrl.pathname.slice(storeBase.length))) return response;
  for (const cookie of cookies) response.cookies.set(cookie);
  ensureFirstSeenCookie(request, response);
  ensureTrafficSourceCookie(request, response);
  recordAdAttributionCookie(request, response);
  keepOutOfSearch(storeKey, response);
  return response;
}

export function proxy(request: NextRequest) {
  if (request.nextUrl.pathname === META_CRAWLER_FILE) return new NextResponse(null, { status: 404 });

  const host = request.headers.get("host") || "";
  const { slug, isCustom } = extractSlug(host, ROOT_DOMAIN, LEGACY_ROOTS);
  const url = request.nextUrl.clone();
  const storePath = `${request.nextUrl.pathname}${request.nextUrl.search}`;

  if (url.pathname.startsWith("/api/") && isLookShop(storeKeyFromRequest(request.headers))) {
    url.pathname = `${LOOK_SHOP_API}${url.pathname.slice("/api".length)}`;
    return NextResponse.rewrite(url);
  }

  // Pass through Next internals and static files
  //
  // The dot test is how a static asset is recognised, but two real tenant
  // routes also carry an extension. Passing those through sent them to the
  // platform root, which has no such route — so a store on its own domain
  // got a 404 for its own manifest and its own sitemap, verified live. They
  // have to be rewritten onto /s/[tenant]/ like every other store page.
  //
  // The editor preview route already names its tenant in the path
  // (/_preview/<slug>/<page>) and checks a tenant-scoped token. The editor
  // loads it on the store's own origin, so on a custom domain or subdomain it
  // must not be pushed under /s/<tenant>/ — that path does not exist, and the
  // merchant saw their store's 404 page instead of the page they were editing.
  //
  // A piece's number can hold a dot (/check/SN.4471), and is no file either.
  //
  // Nothing in public/ lives under /s/, so a dot there is never a static file.
  // Letting it through served any store's page on another store's origin
  // (<shop a>.<root>/s/<shop b>/products/x.y), where shop B's tracking script
  // could read shop A's shoppers. It takes the /s/ and store rules below.
  if (
    url.pathname.startsWith("/_next") ||
    url.pathname.startsWith("/api") ||
    url.pathname.startsWith(BOTID_ROUTE_PREFIX) ||
    isPreviewPath(url.pathname) ||
    (url.pathname.includes(".") &&
      !url.pathname.startsWith("/s/") &&
      !isPieceCheckPath(url.pathname) &&
      !TENANT_ROOT_FILES.has(url.pathname))
  ) {
    return NextResponse.next();
  }

  // A store page on its old address (`<slug>.scheniders.com`) moves to the
  // same path on `<slug>.<root>`, so shared links and ads keep landing. Only
  // page loads: a form or API call from a page opened before the move is
  // still served here (cross-origin, a redirected POST would fail).
  if (!ROOT_IS_LOCAL && (request.method === "GET" || request.method === "HEAD")) {
    const legacy = legacyStoreSlug(host, LEGACY_ROOTS);
    if (legacy && SUBDOMAIN_SLUG.test(legacy)) {
      return NextResponse.redirect(`https://${legacy}.${ROOT_DOMAIN}${storePath}`, 308);
    }
  }

  // www.<root> is not a store: it is the landing page's second address, so it
  // moves to the bare root with the same path and query.
  if (!ROOT_IS_LOCAL && (request.method === "GET" || request.method === "HEAD")) {
    if (host.split(":")[0].trim().toLowerCase() === `www.${ROOT_DOMAIN}`) {
      return NextResponse.redirect(`https://${ROOT_DOMAIN}${storePath}`, 308);
    }
  }

  if (!slug && !isCustom) {
    // Root domain — path-based access (/s/[tenant]/...) or landing page
    // Set x-store-base so tenant layout knows to use path-based links
    if (url.pathname.startsWith("/s/")) {
      const tenantSlug = url.pathname.split("/")[2];
      // On the real root domain every store has its own subdomain. Serving
      // /s/<slug> here put every store on ONE origin, so one merchant's
      // tracking script could read another store's shoppers' carts and
      // drafts. Send the visitor to the store's own origin instead; path mode
      // stays only where there are no subdomains (local development).
      if (tenantSlug && !ROOT_IS_LOCAL) {
        if (!SUBDOMAIN_SLUG.test(tenantSlug)) return new NextResponse(null, { status: 404 });
        const rest = url.pathname.slice(`/s/${tenantSlug}`.length) || "/";
        return NextResponse.redirect(`https://${tenantSlug.toLowerCase()}.${ROOT_DOMAIN}${rest}${url.search}`, 308);
      }
      if (tenantSlug) {
        return toStore(request, tenantSlug, `/s/${tenantSlug}`, storePath, (init) => NextResponse.next(init));
      }
    }
    // The root domain's home is Fermi's landing page, /features its full
    // features page, and /pricing the landing page's pricing section.
    if (url.pathname === "/") {
      url.pathname = LANDING_PAGE;
      return NextResponse.rewrite(url);
    }
    if (url.pathname === "/features") {
      url.pathname = FEATURES_PAGE;
      return NextResponse.rewrite(url);
    }
    if (url.pathname === "/pricing") {
      url.pathname = "/";
      url.hash = "pricing";
      return NextResponse.redirect(url, 307);
    }
    return NextResponse.next();
  }

  // Subdomain / custom domain → rewrite to /s/[tenant]/...
  // x-store-base = "" means links stay root-relative (proxy handles rewrites)
  const tenantKey = isCustom ? `__domain__${slug}` : slug;
  url.pathname = `/s/${tenantKey}${url.pathname}`;
  const response = toStore(request, tenantKey, "", storePath, (init) => NextResponse.rewrite(url, init));
  // One store, one address in search results: the copy on our hosting
  // provider's address stays out of them.
  if (isDeploymentHost(host)) response.headers.set("X-Robots-Tag", "noindex");
  return response;
}

export const config = {
  // `_vercel` = Web Analytics / Speed Insights endpoints; the tenant rewrite
  // below would send them to /s/[tenant]/_vercel/... and lose every page view.
  matcher: ["/((?!_next/static|_next/image|_vercel|favicon.ico).*)"],
};
