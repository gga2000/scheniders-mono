import { NextResponse } from "next/server";
import { createSupabaseServerClient } from "@/lib/supabase-server";
import { z } from "zod";
import { withFailureReport } from "@/lib/job-monitor";
import { ATTRIBUTE_DEFS_UPSERT } from "@/lib/attribute-defs-upsert";
import { CATEGORIES_UPSERT, SIGNUP_TEMPLATE_ID, starterTaxonomy } from "@/lib/starter-store";
import { billingLockRefusal } from "@/lib/billing/lock-refusal";
import { refuseCrossSiteWrite } from "@/lib/auth/own-page-write";

/* ─────────────────────────────────────────────────────────────────── */
/* Onboarding seed endpoint                                              */
/* ─────────────────────────────────────────────────────────────────── */
/*
 * POST /api/store-config-v2/seed
 *
 * Body: { tenant_id: string, config: StoreConfigV2,
 *         categories?: StarterCategory[], attribute_defs?: PackAttribute[] }
 *
 * Writes a full v2 config to `store_config_v2_draft` via the
 * `seed_store_config_v2_draft` SECURITY DEFINER RPC. The RPC verifies
 * tenant membership and only seeds when the store is genuinely fresh
 * (both published + draft are NULL), so a returning merchant can never
 * clobber an existing store by re-opening the wizard.
 *
 * The config is produced by our own `buildStarterStoreConfigV2` seeder
 * from code-defined templates; here we structurally validate the
 * envelope (object, schema_version=2, bounded size) before handing it
 * to the RPC, which re-checks schema_version as a second gate.
 */

// ~512KB cap, matching the patch endpoint. A seeded starter config is a
// few KB; this only guards against an abusive authenticated client.
const MAX_CONFIG_BYTES = 524_288;

const i18n = z.record(z.string(), z.string());
const categorySchema = z.object({
    slug: z.string().min(1).max(64).regex(/^[a-z0-9-]+$/),
    name: z.string().min(1).max(120),
    name_ar: z.string().max(120).nullable().optional(),
    name_en: z.string().max(120).nullable().optional(),
    display_order: z.number().int().min(0).max(999),
});
const attributeSchema = z.object({
    // The table's own CHECK, so a bad key is refused here rather than
    // failing the whole insert.
    key: z.string().regex(/^[a-z][a-z0-9_]{0,62}$/),
    name_i18n: i18n,
    kind: z.enum(["enum", "range", "group_list", "text", "boolean"]),
    options: z.array(z.object({ value: z.string().min(1), label_i18n: i18n })).optional(),
    group_keys: z.array(z.object({ key: z.string().min(1), label_i18n: i18n })).optional(),
    range_min: z.number().optional(),
    range_max: z.number().optional(),
    unit_i18n: i18n.optional(),
    is_filterable: z.boolean().optional(),
    is_comparable: z.boolean().optional(),
    display_order: z.number().int().optional(),
});
const bodySchema = z.object({
    tenant_id: z.string().uuid(),
    config: z
        .object({ schema_version: z.literal(2) })
        .passthrough(),
    /** Starter taxonomy from the content pack — only written on a fresh seed. */
    categories: z.array(categorySchema).max(40).optional(),
    attribute_defs: z.array(attributeSchema).max(40).optional(),
});

/**
 * The default store published at sign-up opens starter categories of its own,
 * so they stay until the merchant publishes. They step behind the chosen
 * template's, so the merchant's list and the store's menu open on those. A
 * category the merchant renamed is theirs, and keeps its place.
 */
async function moveSignupCategoriesLast(
    supabase: Awaited<ReturnType<typeof createSupabaseServerClient>>,
    tenantId: string,
    chosen: ReadonlyArray<{ slug: string }>,
): Promise<string | null> {
    const { data, error } = await supabase
        .from("tenants")
        .select("pack_id:store_config_v2->template->>pack_id")
        .eq("id", tenantId)
        .maybeSingle<{ pack_id: string | null }>();
    if (error) return error.message;
    if (!data?.pack_id) return null;
    const own = new Set(chosen.map((c) => c.slug));
    const left = starterTaxonomy(data.pack_id, SIGNUP_TEMPLATE_ID).categories.filter((c) => !own.has(c.slug));
    const moves = await Promise.all(
        left.map((c, i) =>
            supabase
                .from("categories")
                .update({ display_order: chosen.length + i })
                .eq("tenant_id", tenantId)
                .eq("slug", c.slug)
                .eq("name", c.name),
        ),
    );
    return moves.find((m) => m.error)?.error?.message ?? null;
}

async function handlePOST(request: Request): Promise<NextResponse> {
    const crossSite = refuseCrossSiteWrite(request);
    if (crossSite) return crossSite;
    let raw: unknown;
    try {
        raw = await request.json();
    } catch {
        return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const parsed = bodySchema.safeParse(raw);
    if (!parsed.success) {
        return NextResponse.json({ error: "Bad payload" }, { status: 400 });
    }

    const { tenant_id, config, categories, attribute_defs } = parsed.data;

    let configBytes: number;
    try {
        configBytes = Buffer.byteLength(JSON.stringify(config), "utf8");
    } catch {
        return NextResponse.json({ error: "Unserializable config" }, { status: 400 });
    }
    if (configBytes > MAX_CONFIG_BYTES) {
        return NextResponse.json({ error: "Config too large" }, { status: 400 });
    }

    const supabase = await createSupabaseServerClient();

    const {
        data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
        return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    // The store builder is locked while the store's bill is unpaid (Fermi A1).
    // The id can only narrow this to a refusal; the RPC checks membership.
    const locked = await billingLockRefusal(tenant_id);
    if (locked) return locked;

    const { data, error } = await supabase.rpc("seed_store_config_v2_draft", {
        p_tenant_id: tenant_id,
        p_config: config as never,
    });

    if (error) {
        const code = (error as { code?: string }).code;
        if (code === "42501") {
            return NextResponse.json({ error: "Forbidden" }, { status: 403 });
        }
        if (code === "22023") {
            return NextResponse.json({ error: "Invalid config" }, { status: 400 });
        }
        console.error("[seed] apply failed:", error);
        return NextResponse.json({ error: "Failed to seed store" }, { status: 500 });
    }

    // `data` is the RPC's boolean: true = seeded, false = store already existed.
    const seeded = data === true;

    // Starter taxonomy rides along only with a genuine first seed, under the
    // member's own RLS (categories / product_attribute_defs are tenant-
    // isolated). A failure here leaves a valid store without starter rows,
    // which the merchant can add, so it does not fail the onboarding. It is
    // logged and returned in `taxonomy.errors` so the caller can see it.
    //
    // ON CONFLICT DO NOTHING on the tables' unique keys: a tenant whose
    // store config is fresh can still own categories (made on the products
    // screen first), and one taken slug must not drop the whole batch.
    const taxonomy: { categories: number; attribute_defs: number; errors: string[] } = {
        categories: 0,
        attribute_defs: 0,
        errors: [],
    };
    if (seeded) {
        if (categories?.length) {
            const { error: catErr, data: rows } = await supabase
                .from("categories")
                .upsert(
                    categories.map((c) => ({ ...c, tenant_id, is_visible: true })),
                    CATEGORIES_UPSERT,
                )
                .select("id");
            if (catErr) {
                console.error("[seed] categories failed:", catErr);
                taxonomy.errors.push("categories");
            } else {
                taxonomy.categories = rows?.length ?? 0;
                const orderErr = await moveSignupCategoriesLast(supabase, tenant_id, categories);
                if (orderErr) {
                    console.error("[seed] category order failed:", orderErr);
                    taxonomy.errors.push("category_order");
                }
            }
        }
        if (attribute_defs?.length) {
            const { error: attrErr, data: rows } = await supabase
                .from("product_attribute_defs")
                .upsert(
                    attribute_defs.map((a) => ({ ...a, tenant_id })),
                    ATTRIBUTE_DEFS_UPSERT,
                )
                .select("id");
            if (attrErr) {
                console.error("[seed] attribute defs failed:", attrErr);
                taxonomy.errors.push("attribute_defs");
            } else {
                taxonomy.attribute_defs = rows?.length ?? 0;
            }
        }
    }
    return NextResponse.json({ ok: true, seeded, taxonomy });
}

export const POST = withFailureReport("api/store-config-v2/seed POST", handlePOST);
