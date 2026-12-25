import { cache } from "react";
import { revalidateTag } from "next/cache";
import { withLiveOffers } from "./store-offers";
import { cachedRead } from "./cached-read";
import {
  createSupabaseServerClient,
  createSupabasePublicClient,
  createSupabaseServiceClient,
} from "./supabase/server";
import { redactServerOnlyConfig, type StoreConfigV2 } from "@scheniders/shared";
import { isLookShopSlug, shopOfTriedSlug } from "@scheniders/shared/look-shop";
import type { Tables } from "@scheniders/supabase";
import type { Tenant } from "./types";
import { isDraftViewRequest } from "./draft-view";
import { lookShopBySlug } from "./look-shops/look-shop";

export { DRAFT_VIEW_COOKIE } from "./draft-view";

/**
 * EC29: how long a PUBLIC storefront read is served from Next's data cache
 * before a single request re-fetches it. Caps DB load to ~1 fetch per tenant
 * per window during a viral spike (instead of one round-trip per request);
 * merchant publishes appear within this window. The token-gated PREVIEW path
 * stays uncached so the editor always sees fresh draft state.
 */
const STOREFRONT_CACHE_SECONDS = 60;

/** The cached copy of a shop, by the address it is opened at. */
const slugTag = (slug: string): string => `storefront-tenant-${slug}`;
const domainTag = (domain: string): string => `storefront-tenant-domain-${domain}`;

/**
 * Columns shared between legacy + v2-aware queries. Never `plan` or
 * `settings`: those are the merchant's private data (costs, integrations) and
 * the storefront renders nothing from them.
 */
const BASE_TENANT_COLS =
  "id, business_name, slug, status, branding, store_config, contact_email, contact_phone, address, city, is_demo";

/**
 * Tenants a shopper may see. The row is read with the service client (anon has
 * no access to tenant config: it carries server-only tokens), so this filter
 * does the job the old anon RLS policy did.
 */
const PUBLIC_TENANT_STATUSES = ["trial", "active"] as const;

/**
 * Public storefront column set: v2 published config, never the draft.
 * Anonymous visitors must not receive unpublished merchant changes.
 */
export const PUBLIC_TENANT_COLS = `${BASE_TENANT_COLS}, store_config_v2`;

/**
 * Preview-only column set: includes the draft so the editor can render
 * unpublished changes. Only used by the token-gated preview route.
 */
export const PREVIEW_TENANT_COLS = `${BASE_TENANT_COLS}, store_config_v2, store_config_v2_draft`;

/**
 * The store lookup itself failed (timeout, dropped connection, 5xx, any query
 * error). That is not "no such store": returning null for it made every route
 * answer 404 "Store not found" while the database was out of reach (7 Dec,
 * 00:10Z). Thrown instead, so:
 * - inside `unstable_cache` nothing is stored, and a stale entry keeps being
 *   served while the background refresh fails;
 * - on a cache miss the route shows its error page (a 500 the shopper can
 *   retry), never a 404 that tells them the shop is gone.
 */
export class TenantLookupError extends Error {
  constructor(cause: unknown) {
    const message =
      typeof cause === "object" && cause !== null && "message" in cause
        ? String((cause as { message: unknown }).message)
        : String(cause);
    super(`Store lookup failed: ${message}`, { cause });
    this.name = "TenantLookupError";
  }
}

/**
 * Both storefront clients are the same runtime Supabase API, but @supabase/ssr
 * bundles a different @supabase/supabase-js version than the one installed
 * directly, so their `SupabaseClient` generics don't unify. `selectTenant` is
 * typed for the SSR client; the cached path casts its public client to this.
 */
type ServerClientLike = Awaited<ReturnType<typeof createSupabaseServerClient>>;

async function selectTenant(
  supabase: ServerClientLike,
  filter: { kind: "slug"; value: string } | { kind: "id"; value: string },
  opts?: { includeDraft?: boolean },
): Promise<Tenant | null> {
  const primaryCols = opts?.includeDraft ? PREVIEW_TENANT_COLS : PUBLIC_TENANT_COLS;

  const apply = (cols: string) => {
    const base = supabase.from("tenants").select(cols);
    // The preview path is the merchant's own token-gated view and keeps every
    // status; the public path shows only live stores.
    const scoped = opts?.includeDraft ? base : base.in("status", [...PUBLIC_TENANT_STATUSES]);
    return filter.kind === "slug"
      ? scoped.eq("slug", filter.value).maybeSingle()
      : scoped.eq("id", filter.value).maybeSingle();
  };

  // Try with v2 columns first.
  const v2 = await apply(primaryCols);
  if (!v2.error) return redactTenant((v2.data as Tenant | null) ?? null);

  // Fallback: legacy schema (v2 columns not yet migrated).
  // Postgres error 42703 = "column does not exist".
  const code = (v2.error as { code?: string } | null)?.code;
  if (code !== "42703") {
    console.error("[tenant] resolution error:", v2.error);
    throw new TenantLookupError(v2.error);
  }
  const legacy = await apply(BASE_TENANT_COLS);
  if (legacy.error) {
    console.error("[tenant] legacy resolution error:", legacy.error);
    throw new TenantLookupError(legacy.error);
  }
  return redactTenant((legacy.data as Tenant | null) ?? null);
}

/**
 * Strip server-only secrets (CAPI tokens) from the resolved tenant's config
 * BEFORE it reaches any client component. The storefront serializes the full
 * config into the section tree, so this is the single chokepoint that keeps
 * tokens out of the browser. The checkout server action fetches the tenant
 * separately (its own query) and therefore still sees the tokens for CAPI.
 */
function redactTenant(tenant: Tenant | null): Tenant | null {
  if (!tenant) return null;
  const t = tenant as Tenant & {
    store_config_v2?: unknown;
    store_config_v2_draft?: unknown;
  };
  return {
    ...t,
    store_config_v2: redactServerOnlyConfig(
      t.store_config_v2 as Parameters<typeof redactServerOnlyConfig>[0],
    ),
    store_config_v2_draft: redactServerOnlyConfig(
      t.store_config_v2_draft as Parameters<typeof redactServerOnlyConfig>[0],
    ),
  } as Tenant;
}

/**
 * Resolve a tenant from a subdomain slug.
 *
 * Cached per-request via React `cache` so multiple components in the same
 * request share the same DB call.
 */
const getPublishedTenantBySlug = (slug: string): Promise<Tenant | null> =>
  // React `cache` dedupes within a request; `unstable_cache` persists ACROSS
  // requests (the EC29 win). The callback uses the cookie-free public client so
  // it's safe inside unstable_cache. A 60s TTL bounds staleness, and the tag
  // lets freshenStore drop the copy sooner.
  cachedRead(
    ["storefront-tenant-slug", slug],
    {
      revalidate: STOREFRONT_CACHE_SECONDS,
      tags: ["storefront-tenant", slugTag(slug)],
    },
    async (health): Promise<Tenant | null> => {
      if (!slug) return null;
      // Service client: anon cannot read tenant config (it holds server-only
      // tokens). Cookie-free, so it is safe inside unstable_cache; the status
      // filter and column list in selectTenant keep it to the public row.
      // Cross-version cast (see ServerClientLike) — same runtime API.
      const supabase = createSupabaseServiceClient(health) as unknown as ServerClientLike;
      return selectTenant(supabase, { kind: "slug", value: slug });
    },
  );

/**
 * Draft view: a visitor holding a valid preview token for THIS tenant (in
 * the httpOnly `sb_draft_view` cookie, set by the token-gated
 * /api/draft-view route) sees the real storefront rendered from the
 * unpublished draft, published config as the fallback. The token is
 * re-verified on every request against the resolved tenant, so it expires
 * with the token and never opens another tenant's draft. Everyone else
 * gets the cached published tenant, unchanged.
 *
 * The returned tenant carries `is_draft_view: true` so the render knows
 * the visitor is the merchant, not a shopper, and keeps the production ad
 * pixels silent. This is the ONLY place that sets the flag; the public
 * loaders return the DB row, which has no such column. Exported for tests.
 */
export async function withDraftView(
  published: Tenant | null,
  loadWithDraft: () => Promise<Tenant | null>,
): Promise<Tenant | null> {
  if (!published) return published;
  if (!(await isDraftViewRequest(published.id))) return published;
  const withDraft = await loadWithDraft().catch((error: unknown) => {
    // The published row is already in hand; a failed draft read (logged by
    // selectTenant) falls back to it rather than failing the merchant's page.
    if (error instanceof TenantLookupError) return null;
    throw error;
  });
  // A draft that fails to load still renders the published config, but the
  // visitor is still the merchant — the flag follows the session, not the
  // config that happened to render.
  if (!withDraft) return { ...published, is_draft_view: true };
  return {
    ...withDraft,
    store_config_v2: withDraft.store_config_v2_draft ?? withDraft.store_config_v2,
    store_config_v2_draft: null,
    is_draft_view: true,
  };
}

/**
 * A merchant's own shop in the look they are trying on, at its "try-"
 * address (/store/looks in the merchant app writes it to store_looks). Only a
 * browser holding a preview token for this shop finds it; for anyone else no
 * shop stands there, and the guards lead them to the real one. The merchant is
 * looking, so it is a draft view: nothing is counted and an order placed
 * there is a test. Exported for tests.
 */
export async function triedShop(published: Tenant | null): Promise<Tenant | null> {
  if (!published || !(await isDraftViewRequest(published.id))) return null;
  const { data, error } = await createSupabaseServiceClient()
    .from("store_looks")
    .select("tried_look, tried_config")
    .eq("tenant_id", published.id)
    .maybeSingle();
  if (error) {
    console.error("[tenant] tried look read failed:", error);
    throw new TenantLookupError(error);
  }
  if (!data?.tried_look || !data.tried_config) return null;
  return {
    ...published,
    store_config_v2: redactServerOnlyConfig(data.tried_config as unknown as StoreConfigV2),
    store_config_v2_draft: null,
    is_draft_view: true,
    tried_look: data.tried_look,
  };
}

// Every store page's tenant carries the shop's live offers (lib/store-offers),
// so a section prices delivery with them exactly as the checkout does. The
// editor's preview does too (the loaders below): a fee an offer waives must
// not show there as charged. A preview shop (lib/look-shops) is not in the
// database: no lookup, no draft, no offers.
export const getTenantBySlug = cache(
  async (slug: string): Promise<Tenant | null> => {
    if (isLookShopSlug(slug)) return (await lookShopBySlug(slug))?.tenant ?? null;
    const own = shopOfTriedSlug(slug);
    return withLiveOffers(
      own
        ? await triedShop(await getPublishedTenantBySlug(own))
        : await withDraftView(await getPublishedTenantBySlug(slug), () => getTenantForPreview(slug)),
    );
  },
);

/**
 * Resolve tenant by custom domain (Tier 3+ feature).
 * Stub for now — will query a `tenant_domains` table later.
 */
const getPublishedTenantByCustomDomain = (domain: string): Promise<Tenant | null> =>
    cachedRead(
      ["storefront-tenant-domain", domain],
      {
        revalidate: STOREFRONT_CACHE_SECONDS,
        tags: ["storefront-tenant", domainTag(domain)],
      },
      async (health): Promise<Tenant | null> => {
        if (!domain) return null;
        // Cross-version cast (see ServerClientLike) — same runtime API.
        const supabase =
          createSupabasePublicClient(health) as unknown as ServerClientLike;
        const { data, error } = await supabase
          .from("tenant_domains")
          .select("tenant_id")
          .eq("domain", domain)
          .eq("verified", true)
          .maybeSingle()
          .then((r) => ({
            ...r,
            data: r.data as Pick<Tables<"tenant_domains">, "tenant_id"> | null,
          }));
        if (error) {
          console.error("[tenant] domain resolution error:", error);
          throw new TenantLookupError(error);
        }

        if (!data?.tenant_id) return null;
        // The domain lookup stays anon (its own RLS policy); the tenant row
        // needs the service client, as in getPublishedTenantBySlug.
        const service = createSupabaseServiceClient(health) as unknown as ServerClientLike;
        return selectTenant(service, { kind: "id", value: data.tenant_id });
      },
    );

export const getTenantByCustomDomain = cache(
  async (domain: string): Promise<Tenant | null> =>
    withLiveOffers(
      await withDraftView(await getPublishedTenantByCustomDomain(domain), () =>
        getTenantByCustomDomainForPreview(domain),
      ),
    ),
);

/**
 * The next visit to a shop, at any of its addresses, reads it anew. For its
 * merchant, who just changed it and opens it to see (app/api/store-fresh):
 * until then a visitor may get a copy a minute old, and once more after that.
 */
export async function freshenStore(shop: Pick<Tenant, "id" | "slug">): Promise<void> {
  revalidateTag(slugTag(shop.slug), { expire: 0 });
  const { data, error } = await createSupabaseServiceClient()
    .from("tenant_domains")
    .select("domain")
    .eq("tenant_id", shop.id)
    .eq("verified", true);
  if (error) {
    // The shop still opens; its own domain shows the change within the minute.
    console.error("[tenant] domains read failed:", error);
    return;
  }
  for (const { domain } of data) revalidateTag(domainTag(domain), { expire: 0 });
}

/**
 * Resolve a tenant for the token-gated editor preview route.
 *
 * Unlike `getTenantBySlug`, this includes `store_config_v2_draft` so the
 * editor can render unpublished changes. Call this ONLY from the preview
 * route — never from public storefront routes.
 */
export const getTenantForPreview = cache(async (slug: string): Promise<Tenant | null> => {
  if (!slug) return null;
  // Service role, NOT the anon client. `anon_revoke_tenant_draft`
  // (2026-08-17) revoked anon's column privilege on
  // `store_config_v2_draft` so an unpublished store cannot be scraped —
  // which left this resolver asking for a column its own client may not
  // read, and every preview died on "42501 permission denied for table
  // tenants". The route is token-gated (HMAC, and the token's tenant_id
  // must match the resolved tenant), so reading the draft with elevated
  // rights here is the intended design, not a shortcut.
  // Cross-version cast (see ServerClientLike) — same runtime API.
  const supabase =
    createSupabaseServiceClient() as unknown as ServerClientLike;
  return withLiveOffers(await selectTenant(supabase, { kind: "slug", value: slug }, { includeDraft: true }));
});

/**
 * Resolve a tenant by custom domain for the token-gated editor preview route.
 * Like `getTenantByCustomDomain` but includes `store_config_v2_draft` so the
 * editor renders unpublished changes when previewing via a custom-domain URL.
 * Preview only — never call from public storefront routes.
 */
export const getTenantByCustomDomainForPreview = cache(
  async (domain: string): Promise<Tenant | null> => {
    if (!domain) return null;
    // Service role for the same reason as `getTenantForPreview`.
    // Cross-version cast (see ServerClientLike) — same runtime API.
    const supabase =
      createSupabaseServiceClient() as unknown as ServerClientLike;
    const { data, error } = await supabase
      .from("tenant_domains")
      .select("tenant_id")
      .eq("domain", domain)
      .eq("verified", true)
      .maybeSingle()
      .then(r => ({ ...r, data: r.data as Pick<Tables<"tenant_domains">, "tenant_id"> | null }));
    if (error) {
      console.error("[tenant] domain resolution error:", error);
      throw new TenantLookupError(error);
    }

    if (!data?.tenant_id) return null;
    return withLiveOffers(await selectTenant(supabase, { kind: "id", value: data.tenant_id }, { includeDraft: true }));
  },
);
