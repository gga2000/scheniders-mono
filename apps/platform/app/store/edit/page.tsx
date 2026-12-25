import { redirect } from "next/navigation";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { emptyStoreConfigV2, resolveShopIdentity } from "@scheniders/shared";
import { resolvePreviewTokenSecret, signPreviewToken } from "@scheniders/shared/preview-token";
import type { StoreConfigV2, PageId, TrackerChannels } from "@scheniders/shared";
import type {
    Product as SectionProduct,
    Category as SectionCategory,
} from "@scheniders/sections";
import { resolveTenantWhatsapp, resolveTrackerContact } from "@scheniders/sections/helpers/whatsapp";
import { hasUnpublishedDraft } from "@/lib/store-draft";
import { isSignupDefault } from "@/lib/store-onboarding-state";
import { EditorShell } from "@/components/store-builder-v2/editor-shell";
import type { InspectorTab } from "@/components/store-builder-v2/inspector-rail";
import type { SettingsSectionId } from "@/components/store-builder-v2/page-tree";

/**
 * Settings screens reachable via a Command Center `?screen=` deep-link.
 * "health" is intentionally excluded — it's an inline inspector tab, not a
 * full-screen takeover, so it has no system_screen to open.
 */
const DEEP_LINK_SCREENS: readonly SettingsSectionId[] = [
    "brand_kit",
    "versions",
    "scheduled",
    "experiments",
    "segments",
    "i18n",
    "redirects",
    "pixels",
    "shipping",
    "discounts",
    "bundles",
    "cart_recovery",
    "loyalty",
    "order_status",
    "free_gift",
    "finding",
    "single_product",
    "template_updates",
    "custom_pages",
    "nav",
    "booking",
];

/**
 * Inspector-rail tabs reachable via a `?tab=` deep-link (e.g. the Command
 * Center "SEO" tile). These are inline tabs alongside the canvas, not
 * full-screen `?screen=` takeovers.
 */
const DEEP_LINK_TABS: readonly InspectorTab[] = ["blocks", "style", "seo", "health"];

const PREVIEW_PRODUCTS_LIMIT = 24;

// 1-hour TTL for the editor's preview iframe. The editor session is
// kept fresh by re-minting on full reload — page navigations stay
// inside the iframe via postMessage and don't require a new token.
const PREVIEW_TOKEN_TTL_SECONDS = 60 * 60;

// Dev fallback so a developer running just the platform with no signing
// key (no PREVIEW_TOKEN_SECRET and no service-role key) still gets a working
// preview. The storefront accepts this exact string only when it has no key
// either and NODE_ENV !== "production".
const DEV_PREVIEW_TOKEN = "dev-preview-token";

interface TenantMemberRow {
    tenant_id: string;
    tenants: {
        id: string;
        slug: string;
        business_name: string;
        store_config_v2: StoreConfigV2 | null;
        store_config_v2_draft: StoreConfigV2 | null;
        updated_at: string | null;
        store_config_rev: number | null;
        store_config_sync_rev: number | null;
        /** Only `contact` (the order tracker's `{contact}`) and the legacy
         *  SEO share image (health check) are read. */
        store_config: {
            contact?: { whatsapp_number?: string | null; phone_number?: string | null } | null;
            seo?: { og_image_url?: string | null } | null;
        } | null;
        contact_phone: string | null;
    } | null;
}

/** The numbers the storefront's order tracker reaches this store on, by the
 *  tracker's own resolvers: `call` fills `{contact}` and rings, `whatsapp`
 *  opens WhatsApp. */
function trackingChannels(tenant: unknown): Pick<TrackerChannels, "call" | "whatsapp"> {
    return { call: resolveTrackerContact(tenant), whatsapp: resolveTenantWhatsapp(tenant) };
}

export default async function StoreV2Page({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
    const supabase = await createSupabaseServerClient();

    // Command Center deep-links (?screen=/?page=/?section=) — open the editor
    // on the exact target the merchant clicked instead of the default state.
    const sp = await searchParams;
    const rawScreen = typeof sp.screen === "string" ? sp.screen : undefined;
    const initialSystemScreen =
        rawScreen && (DEEP_LINK_SCREENS as readonly string[]).includes(rawScreen)
            ? (rawScreen as SettingsSectionId)
            : undefined;
    const requestedPageId = typeof sp.page === "string" ? sp.page : null;
    const initialSectionId =
        typeof sp.section === "string" ? sp.section : null;
    const initialFieldKey =
        initialSectionId && typeof sp.field === "string" ? sp.field : null;
    // "See its page in the store editor" from a product's own editor.
    const initialProductId = typeof sp.product === "string" ? sp.product : null;
    const rawTab = typeof sp.tab === "string" ? sp.tab : undefined;
    const initialInspectorTab =
        rawTab && (DEEP_LINK_TABS as readonly string[]).includes(rawTab)
            ? (rawTab as InspectorTab)
            : null;
    // Health fix "add a section here" (?open=add_section): land with the
    // section picker open on the requested page.
    const initialOpenPicker = sp.open === "add_section";
    // Wizard handoff (?welcome=1): show the one-time Arabic welcome card.
    const initialWelcome = sp.welcome === "1";

    const {
        data: { user },
    } = await supabase.auth.getUser();
    if (!user) redirect("/login");

    // The editor must open the same store the hub shows: the user's ACTIVE
    // tenant (user_profiles.current_tenant_id), not whichever membership row
    // comes back first. `.single()` over every membership errors for anyone in
    // two tenants and bounces them to /store; an inactive membership must not
    // open an editor at all.
    const { data: profile } = await supabase
        .from("user_profiles")
        .select("current_tenant_id")
        .eq("id", user.id)
        .maybeSingle();

    let memberQuery = supabase
        .from("tenant_members")
        .select(
            "tenant_id, tenants(id, slug, business_name, store_config_v2, store_config_v2_draft, updated_at, store_config_rev, store_config_sync_rev, store_config, contact_phone)",
        )
        .eq("user_id", user.id)
        .eq("status", "active");
    if (profile?.current_tenant_id) {
        memberQuery = memberQuery.eq("tenant_id", profile.current_tenant_id);
    }
    const { data: member } = await memberQuery.limit(1).maybeSingle<TenantMemberRow>();

    if (!member?.tenants) redirect("/store");

    const t = member.tenants;
    const draft = t.store_config_v2_draft;
    const published = t.store_config_v2;

    const initialConfig: StoreConfigV2 = draft ?? published ?? emptyStoreConfigV2();
    // A deep-link naming a page this store does not have opens the default
    // page, not a blank canvas.
    const initialPageId: PageId | null =
        initialConfig.pages.find((p) => p.page_id === requestedPageId)?.page_id ?? null;
    const hasPublished = !!published;
    // Start dirty (Publish enabled) when the saved draft actually differs from
    // the live store (the hub uses the same rule), or when the live store is
    // still the sign-up default: the setup guide saves the name and logo
    // straight onto it, with no draft, and the merchant's own publish is what
    // opens the shop (lib/merchant-guide/foundation.ts).
    const initiallyDirty = hasUnpublishedDraft(draft, published) || isSignupDefault(published);
    // BUG25: the published "generation" counter at hydration — publish rejects
    // if the live rev has moved on (another editor published in the meantime).
    const initialRev = t.store_config_rev ?? 0;
    // The draft/live revision at hydration: a save or publish from an editor
    // whose copy is behind it is merged first, never written over it.
    const initialSyncRev = t.store_config_sync_rev ?? 0;

    // Mint the preview token server-side. The client never sees the
    // secret — only the resulting short-lived token.
    const previewSecret = resolvePreviewTokenSecret();
    const previewToken = previewSecret
        ? signPreviewToken({ tenant_id: t.id }, previewSecret, PREVIEW_TOKEN_TTL_SECONDS)
        : DEV_PREVIEW_TOKEN;

    // Fetch real products + categories so the inline LivePreview renders
    // actual content (not placeholder grids). Failures degrade to empty
    // arrays — sections render their own empty states.
    const [productsRes, categoriesRes] = await Promise.all([
        supabase
            .from("products")
            .select(
                "id, tenant_id, name, slug, description, short_description, price, website_price, compare_at_price, image_url, stock_quantity, reserved_quantity, sku, is_archived, is_visible, display_order, category_id, created_at",
            )
            .eq("tenant_id", t.id)
            .eq("is_visible", true)
            .eq("is_archived", false)
            .order("display_order", { ascending: true })
            .limit(PREVIEW_PRODUCTS_LIMIT),
        supabase
            .from("categories")
            .select(
                "id, tenant_id, name, slug, description, image_url, parent_id, display_order",
            )
            .eq("tenant_id", t.id)
            .eq("is_visible", true)
            .order("display_order", { ascending: true }),
    ]);

    const previewProducts = (productsRes.data ?? []) as unknown as SectionProduct[];
    const previewCategories = (categoriesRes.data ?? []) as unknown as SectionCategory[];

    return (
        <EditorShell
            tenant={{
                id: t.id,
                slug: t.slug,
                // The name the live store shows, else the sign-up one (lib shop-identity rule).
                business_name: resolveShopIdentity({
                    identityName: published?.brand_kit?.identity?.name,
                    businessName: t.business_name,
                }).name,
                // Only the contact slice crosses to the client, never the
                // whole legacy store_config row.
                contact_fields: {
                    store_config: {
                        contact: t.store_config?.contact ?? null,
                        seo: { og_image_url: t.store_config?.seo?.og_image_url ?? null },
                    },
                    contact_phone: t.contact_phone,
                },
                // Resolved here, from the same fields and helpers the
                // storefront tracker uses, so the "Order tracking messages"
                // preview drops exactly the lines and buttons the shopper
                // would not see. Only the numbers cross to the client, not
                // the store_config row. The commerce slice is the one being
                // edited (draft, else published): its structured call number
                // is what the tracker dials first, and its WhatsApp number
                // what it falls back to, once this config is live.
                tracking_channels: trackingChannels({
                    store_config: t.store_config,
                    contact_phone: t.contact_phone,
                    store_config_v2: { commerce: initialConfig.commerce },
                }),
            }}
            initialConfig={initialConfig}
            publishedConfig={published ?? null}
            hasPublished={hasPublished}
            initiallyDirty={initiallyDirty}
            initialRev={initialRev}
            initialSyncRev={initialSyncRev}
            previewToken={previewToken}
            previewProducts={previewProducts}
            previewCategories={previewCategories}
            initialSystemScreen={initialSystemScreen}
            initialPageId={initialPageId}
            initialWelcome={initialWelcome}
            initialSectionId={initialSectionId}
            initialFieldKey={initialFieldKey}
            initialProductId={initialProductId}
            initialInspectorTab={initialInspectorTab}
            initialOpenPicker={initialOpenPicker}
        />
    );
}
