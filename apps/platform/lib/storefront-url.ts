// =====================================================================
// Where a tenant's storefront lives
// =====================================================================
// Pure so it can be tested: the hook around it only supplies the verified
// custom domain. Getting this wrong is quiet and expensive — the editor
// preview points at the wrong origin and the merchant sees a storefront
// that is not the one they are editing.
// =====================================================================

/** The conventional local storefront port, used only when nothing else says. */
export const DEFAULT_DEV_STOREFRONT_PORT = 3001;

export interface StorefrontUrlInput {
  slug: string;
  /** A verified custom domain, when the tenant has one. */
  customDomain?: string | null;
  /** NEXT_PUBLIC_STOREFRONT_ROOT_DOMAIN — may carry a port in development. */
  rootDomain?: string | null;
  /** The hostname the platform itself is being served from. */
  hostname?: string | null;
}

function isLocal(host: string | null | undefined): boolean {
  return Boolean(host && (host === "localhost" || host.startsWith("localhost:")));
}

export function buildStorefrontUrl({
  slug,
  customDomain,
  rootDomain,
  hostname,
}: StorefrontUrlInput): string {
  // On localhost the production root domain is unreachable, so the preview
  // has to point at a local storefront. Honour a configured local origin
  // first — the dev port is not always 3001, and hardcoding it sends the
  // merchant to whatever happens to be listening there, which may be a
  // different checkout of the same app.
  if (isLocal(hostname)) {
    const origin = isLocal(rootDomain)
      ? rootDomain
      : `localhost:${DEFAULT_DEV_STOREFRONT_PORT}`;
    return `http://${origin}/s/${slug}`;
  }

  if (customDomain) return `https://${customDomain}`;

  if (rootDomain && !isLocal(rootDomain)) {
    return `https://${slug}.${rootDomain}`;
  }

  // Root domain is a local value while the platform is served from a real
  // host: no subdomain to build, so fall back to the path form.
  return `http://${rootDomain}/s/${slug}`;
}

export interface VerifiedDomain {
  domain: string;
  created_at: string | null;
}

/** A Vercel-issued host is plumbing, not the address shoppers know. */
function isPlatformHost(domain: string): boolean {
  return domain.endsWith(".vercel.app");
}

/**
 * The one domain links and the editor preview should use when a store has
 * several verified domains (e.g. shop.example.com and www.shop.example.com).
 * Without an order the database hands back any of them, so "Visit store"
 * sometimes opened a different address each load. Order: the www form before
 * the bare one, then the oldest, so the pick is stable across loads.
 *
 * A Vercel-issued host is never picked: when a store's own domain goes away
 * (the perfume store's lapsed scheniders.com), its old vercel.app row is all
 * that is left, and the store's real address is then its <slug>.<root>
 * subdomain, not Vercel plumbing. Null sends the caller there.
 */
export function pickPrimaryDomain(domains: readonly VerifiedDomain[]): string | null {
  const real = domains.filter((d) => !isPlatformHost(d.domain));
  if (real.length === 0) return null;
  const rank = (d: VerifiedDomain): number => (d.domain.startsWith("www.") ? 0 : 1);
  const sorted = [...real].sort((a, b) => {
    const byRank = rank(a) - rank(b);
    if (byRank !== 0) return byRank;
    return (a.created_at ?? "").localeCompare(b.created_at ?? "");
  });
  return sorted[0].domain;
}

/**
 * Where the merchant app can show an image that lives in the storefront's
 * own public folder. Product data stores those as a root-relative path
 * ("/scent-notes/mint.webp"), which every store host serves itself, so a
 * shopper's browser fetches it from the page's own origin. That path means
 * nothing on the merchant app's host, so its previews read it from the
 * storefront root domain instead. Any other URL is returned unchanged.
 */
export function storefrontAssetUrl(src: string, rootDomain: string): string {
  if (!src.startsWith("/") || src.startsWith("//")) return src;
  const scheme = isLocal(rootDomain) ? "http" : "https";
  return `${scheme}://${rootDomain}${src}`;
}

/**
 * A store's address for a frame in this app. The one looking is the merchant,
 * not a shopper: `sb_quiet=1` makes the storefront skip ad pixels, funnel page
 * views and test exposures, so opening the page never inflates the store's
 * numbers. Takes an absolute address, as buildStorefrontUrl returns.
 */
export function quietUrl(url: string): string {
  const u = new URL(url);
  u.searchParams.set("sb_quiet", "1");
  return u.toString();
}
