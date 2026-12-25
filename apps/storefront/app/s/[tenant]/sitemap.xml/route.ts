// =====================================================================
// Per-tenant sitemap
// =====================================================================
// The storefront had no sitemap at all, and `robots.ts` named none — so
// every store's products, categories and merchant-authored pages were left
// entirely to crawl discovery. That matters most for exactly the pages a
// merchant writes to be found: a guide has no shopper linking to it yet.
//
// One sitemap per tenant, because one store's pages are not another's. The
// URLs are built from the store's own base, so a store on a subdomain or a
// custom domain lists its own hostname rather than the platform path it
// happens to be rendered from.
//
// Only pages that are actually served appear: nothing hidden, nothing
// noindex, nothing scheduled for a future date. A sitemap that lists a 404
// or a page marked noindex is a contradiction a crawler has to resolve, and
// it resolves it by trusting the sitemap less.
// =====================================================================

import { NextResponse } from "next/server";
import {
    findCustomPage,
    isBuilderConfig,
    listArticleSummaries,
    type CustomPage,
    type StoreConfigV2,
} from "@scheniders/shared";
import { isLookShopId } from "@/lib/look-shops/look-shop";
import { getTenantBySlug, getTenantByCustomDomain } from "@/lib/tenant";
import { listProductSitemapEntries, readCategories } from "@/lib/queries";
import { getStorefrontBase } from "@/lib/seo";
import { pickV2Page } from "@/lib/storefront-runtime";

export const dynamic = "force-dynamic";

interface Entry {
    loc: string;
    lastmod?: string;
    /** The page's main picture, for image search. */
    image?: string;
    /** Relative priority within this store. Crawlers treat it as a hint. */
    priority: string;
}

function xmlEscape(value: string): string {
    return value
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
}

/** ISO date only — a crawler does not need the time an article was saved. */
function isoDate(value: string | null | undefined): string | undefined {
    if (!value) return undefined;
    const t = Date.parse(value);
    if (Number.isNaN(t)) return undefined;
    return new Date(t).toISOString().slice(0, 10);
}

/** A picture the sitemap can name: a full web address, nothing relative. */
function webAddress(value: string | null): string | undefined {
    const url = value?.trim();
    return url && URL.canParse(url) && /^https?:/i.test(url) ? url : undefined;
}

function render(entries: Entry[]): string {
    const body = entries
        .map((e) => {
            const parts = [`    <loc>${xmlEscape(e.loc)}</loc>`];
            if (e.lastmod) parts.push(`    <lastmod>${e.lastmod}</lastmod>`);
            if (e.image) {
                parts.push(`    <image:image><image:loc>${xmlEscape(e.image)}</image:loc></image:image>`);
            }
            parts.push(`    <priority>${e.priority}</priority>`);
            return `  <url>\n${parts.join("\n")}\n  </url>`;
        })
        .join("\n");
    return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${body}\n</urlset>\n`;
}

/** A custom page is servable when it is neither hidden nor marked noindex. */
function isListable(page: CustomPage): boolean {
    return page.hidden !== true && page.meta?.noindex !== true;
}

export async function GET(
    _req: Request,
    { params }: { params: Promise<{ tenant: string }> },
): Promise<NextResponse> {
    const { tenant: tenantParam } = await params;
    const tenant = tenantParam.startsWith("__domain__")
        ? await getTenantByCustomDomain(tenantParam.replace("__domain__", ""))
        : await getTenantBySlug(tenantParam);
    // Search never lists a preview shop (proxy, keepOutOfSearch).
    if (!tenant || isLookShopId(tenant.id)) {
        return new NextResponse("Not found", { status: 404 });
    }

    const { baseUrl } = await getStorefrontBase(tenantParam);
    const v2 =
        (tenant as { store_config_v2?: StoreConfigV2 | null }).store_config_v2 ?? null;

    const entries: Entry[] = [{ loc: baseUrl || "/", priority: "1.0" }];

    entries.push({ loc: `${baseUrl}/products`, priority: "0.6" });
    for (const pageId of ["about", "faq", "contact"] as const) {
        // A store builder store shows these pages only as its config holds
        // them: an about page with no sections is not found.
        if (isBuilderConfig(v2) && pickV2Page(v2, pageId) === null) continue;
        entries.push({ loc: `${baseUrl}/${pageId}`, priority: "0.6" });
    }
    for (const path of [
        "/policies/shipping",
        "/policies/returns",
        "/policies/terms",
        "/policies/privacy",
    ]) {
        entries.push({ loc: `${baseUrl}${path}`, priority: "0.3" });
    }

    const [products, categories] = await Promise.all([
        listProductSitemapEntries(tenant.id),
        readCategories(tenant.id),
    ]);

    for (const c of categories) {
        const slug = c.slug ?? c.id;
        entries.push({
            loc: `${baseUrl}/categories/${encodeURIComponent(slug)}`,
            priority: "0.7",
        });
    }
    for (const p of products) {
        const slug = p.slug ?? p.id;
        entries.push({
            loc: `${baseUrl}/products/${encodeURIComponent(slug)}`,
            lastmod: isoDate(p.updated_at),
            image: webAddress(p.image_url),
            priority: "0.8",
        });
    }

    // Guides carry their publish date, and rank above an ordinary custom page:
    // they are written to be found, where a landing page usually is not.
    // Custom pages belong to a store builder config: a store without one has
    // none to list (pickCustomPage, which serves them).
    const customPages = isBuilderConfig(v2) ? v2.custom_pages : undefined;
    const articles = listArticleSummaries(customPages, { now: new Date() });
    const articleSlugs = new Set<string>();
    for (const a of articles) {
        const page = findCustomPage(customPages, a.slug);
        if (!page || !isListable(page)) continue;
        articleSlugs.add(a.slug);
        entries.push({
            loc: `${baseUrl}/p/${encodeURIComponent(a.slug)}`,
            lastmod: isoDate(a.published_at),
            priority: "0.7",
        });
    }
    for (const page of customPages ?? []) {
        if (!isListable(page) || articleSlugs.has(page.slug)) continue;
        // A scheduled article is excluded here too: `listArticleSummaries`
        // left it out, so it must not slip back in as an ordinary page.
        if (page.article?.published_at) {
            const t = Date.parse(page.article.published_at);
            if (!Number.isNaN(t) && t > Date.now()) continue;
        }
        entries.push({ loc: `${baseUrl}/p/${encodeURIComponent(page.slug)}`, priority: "0.5" });
    }

    return new NextResponse(render(entries), {
        headers: {
            "Content-Type": "application/xml; charset=utf-8",
            // The merchant's draft view is theirs alone and never shared.
            "Cache-Control": tenant.is_draft_view ? "private, no-store" : "public, max-age=0, s-maxage=3600",
        },
    });
}
