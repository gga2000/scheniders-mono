import { headers } from "next/headers";
import { redirect, permanentRedirect } from "next/navigation";
import { matchRedirect } from "@scheniders/shared";
import type { StoreConfigV2 } from "@scheniders/shared";

/**
 * Enforce a tenant's configured URL redirects (N3) for a would-be-404 path.
 *
 * Call BEFORE `notFound()` on slug-driven routes (product/category): if the
 * relative path matches a published redirect rule, this issues a 308 (or 307
 * for temporary) and never returns. The target is resolved under the store's
 * public base (`x-store-base`: bare on a subdomain or custom domain,
 * `/s/<tenant>` in path mode). No-op when nothing matches, so the caller falls
 * through to `notFound()`.
 *
 * SECURITY: only SAME-STORE relative redirects are honored. An absolute or
 * protocol-relative `to` (`https://evil.com`, `//evil.com`) would be an open
 * redirect — and since the publish path can't yet guarantee a rule wasn't
 * injected by a low-privilege member, we refuse off-site targets outright and
 * fall through to 404 rather than bounce the visitor off-domain (phishing/SEO
 * hijack vector — see EC5).
 *
 * The visitor's query string comes along. Ads land on these old links with
 * `fbclid` / `ttclid` / `utm_*`; dropping them on the hop loses the click id
 * the pixel needs and the source the order is attributed to.
 */
export async function enforceRedirect(
    config: StoreConfigV2 | null | undefined,
    tenantParam: string,
    relativePath: string,
): Promise<void> {
    const match = matchRedirect(relativePath, config?.redirects);
    if (!match) return;

    // Reject off-site / protocol-relative / scheme-bearing targets.
    if (/^[a-z][a-z0-9+.-]*:/i.test(match.to) || match.to.startsWith("//")) {
        return;
    }

    const path = match.to.startsWith("/") ? match.to : `/${match.to}`;
    // Percent-encode non-ASCII target paths (Arabic slugs are common here) —
    // a raw multibyte Location header 500s the response.
    const encoded = encodeURI(path);
    const h = await headers();
    // The internal `/s/<tenant>` route segment must never leak into the
    // browser-facing Location. On a custom domain (`/s/__domain__<host>/…`)
    // and on a store subdomain (`<slug>.usefermi.com`) the host already names
    // the store, the proxy says so with `x-store-base: ""`, and it re-rewrites
    // the bare path inbound. Only path mode (local `/s/<slug>`) keeps the
    // prefix. Before this, a subdomain store's ad link /products/perseviron
    // 308'd to /s/<slug>/products/… on its own host: a 404.
    const storeBase = tenantParam.startsWith("__domain__")
        ? ""
        : h.get("x-store-base") ?? `/s/${tenantParam}`;
    const target = withVisitorQuery(`${storeBase}${encoded}`, h.get("x-store-path"));

    // `permanentRedirect`/`redirect` throw to interrupt rendering.
    if (match.permanent) permanentRedirect(target);
    redirect(target);
}

/**
 * `target` plus the query of the URL the visitor asked for (`x-store-path`,
 * set by the proxy on every store request). Only the search part is read,
 * parsed against a throwaway origin, so the header can never change where the
 * redirect points. A target that already has its own query keeps it, and the
 * visitor's parameters are appended after it.
 */
export function withVisitorQuery(target: string, storePath: string | null): string {
    if (!storePath) return target;
    const search = new URL(storePath, "http://store.invalid").search;
    if (!search) return target;
    return target.includes("?") ? `${target}&${search.slice(1)}` : `${target}${search}`;
}
