import { ATTRIBUTE_DEFS_UPSERT } from "@/lib/attribute-defs-upsert";
import { attributeTemplatesFor, mergeAttributeSets, packIdFor, type BusinessTypeId } from "@/lib/business-types";
import { reportOrderError } from "@/lib/order-telemetry";
import { passwordIsWeak } from "@/lib/password-policy";
import { recordPasswordStrength } from "@/lib/password-reminder";
import { linkSignupProof } from "@/lib/signup-phone-code";
import { buildStarterStoreConfigV2, CATEGORIES_UPSERT, SIGNUP_TEMPLATE_ID, starterCategoryRows } from "@/lib/starter-store";
import { DEFAULT_PACK_ID } from "@/lib/store-templates/content-packs";
import type { createSupabaseServiceClient } from "@/lib/supabase-server";
import { ensureUniqueSlug } from "@/lib/tenant";
import { TRIAL_DAYS } from "@/lib/trial";
import type { signupDoor } from "@scheniders/shared/signup-door";

/**
 * The shop a sign-up makes (/api/auth/signup), for an account that already
 * exists. In two parts: the shop and its owner's profile, without which there
 * is nothing, and then everything around them, without which the shop still
 * works.
 */

type ServiceClient = ReturnType<typeof createSupabaseServiceClient>;

/**
 * Every self-serve signup starts a 7-day trial on Team, with no order cap
 * (Fermi handoff A1 and Q6). The merchant picks the plan they will pay for on
 * the billing page (change_plan stores it as the subscription's pending plan);
 * one who does not pick pays for Team. The plan is never taken from the request.
 */
const TRIAL_PLAN = "growth";

// Two sign-ups picking the same free slug at once: the loser's insert hits the
// unique index, and the next lookup sees the winner and picks the next slug.
const SLUG_ATTEMPTS = 3;
const UNIQUE_VIOLATION = "23505";

export interface ShopOwner {
    userId: string;
    email: string;
}

/** A mobile its owner proved with a WhatsApp code, and the proof that was spent on it. */
export interface VerifiedPhone {
    phone: string;
    proof: string;
}

export interface ShopDetails {
    name: string;
    /** «شنو تبيع؟» (Fermi B10), in the order ticked. */
    businessTypes: BusinessTypeId[];
    /**
     * `first`: the address to try. One the merchant `chosen` is taken exactly
     * or refused; one made from the name moves on from `base` to the next free one.
     */
    address: { first: string; base: string; chosen: boolean };
    /** The owner's mobile, the store's WhatsApp. */
    contactPhone: string | null;
    verified: VerifiedPhone | null;
    city: string | null;
    /** Where the shop came from. */
    door: ReturnType<typeof signupDoor>;
}

export interface CreatedShop {
    id: string;
    slug: string;
    metadata: Record<string, unknown> | null;
    /** The trade's starter pack, which its categories come from too. */
    packId: string;
    trialEndsAt: string;
}

/** `has_shop`: the account has one already, most often from a second press of the same button. */
export type ShopCreation =
    | { ok: true; shop: CreatedShop }
    | { ok: false; reason: "slug_taken" }
    | { ok: false; reason: "has_shop" }
    | { ok: false; reason: "failed"; message: string };

/**
 * The shop and its owner's profile, both or neither. The account and the
 * spent phone proof are the caller's to give back when this fails.
 */
export async function createShop(db: ServiceClient, owner: ShopOwner, details: ShopDetails): Promise<ShopCreation> {
    const { name, businessTypes, address, contactPhone, verified, city, door } = details;
    const trialEndsAt = new Date(Date.now() + TRIAL_DAYS * 24 * 60 * 60 * 1000).toISOString();

    // Published from day one so the store's own address shows a designed
    // store, not a blank page. Stamped "signup": the onboarding wizard
    // still runs and seeds the merchant's real choice over it.
    const packId = packIdFor(businessTypes) ?? DEFAULT_PACK_ID;
    const starterConfig = buildStarterStoreConfigV2({
        templateId: SIGNUP_TEMPLATE_ID,
        packId,
        businessName: name,
        whatsappNumber: contactPhone ?? undefined,
        source: "signup",
    });

    const insertTenant = async (slug: string) => db
        .from("tenants")
        .insert({
            business_name: name,
            slug,
            plan: TRIAL_PLAN,
            status: "trial",
            trial_ends_at: trialEndsAt,
            store_config_v2: starterConfig,
            config_version: 2,
            contact_email: owner.email,
            contact_phone: contactPhone,
            contact_phone_verified_at: verified ? new Date().toISOString() : null,
            city,
            business_types: businessTypes,
            signup_source: door.source,
            signup_detail: door.detail,
            store_config: {
                template: "general",
                hero: {
                    title: name,
                    subtitle: "",
                    cta_text: "تسوق الآن",
                    image_url: null,
                },
                contact: {
                    whatsapp_number: contactPhone,
                    instagram: null,
                    facebook: null,
                    tiktok: null,
                },
                about: { enabled: false, title: "من نحن", body: "" },
                sections_order: ["hero", "products", "categories", "about"],
                enable_whatsapp_order: true,
            },
        })
        .select()
        .single();

    let created = await insertTenant(address.first);
    // An address the merchant chose is never swapped for another; one made
    // from the name moves on to the next free one.
    for (let attempt = 1; !address.chosen && attempt < SLUG_ATTEMPTS && created.error?.code === UNIQUE_VIOLATION; attempt++) {
        // A failed lookup keeps the unique-violation error, and the shop is not made.
        const nextSlug = await ensureUniqueSlug(address.base).catch((lookupErr: unknown) => {
            reportOrderError(lookupErr, { operation: "signup-slug-retry" });
            return null;
        });
        if (!nextSlug) break;
        created = await insertTenant(nextSlug);
    }
    const { data: tenant, error: tenantError } = created;
    if (tenantError) {
        // Another sign-up took the chosen address a moment ago.
        if (address.chosen && tenantError.code === UNIQUE_VIOLATION) return { ok: false, reason: "slug_taken" };
        return { ok: false, reason: "failed", message: `Failed to create tenant: ${tenantError.message}` };
    }

    if (verified) await linkSignupProof(db, verified.proof, tenant.id);

    const { error: profileError } = await db.from("user_profiles").insert({
        id: owner.userId,
        email: owner.email,
        display_name: name,
        role: "admin",
        current_tenant_id: tenant.id,
    });
    if (profileError) {
        await db.from("tenants").delete().eq("id", tenant.id);
        if (profileError.code === UNIQUE_VIOLATION) return { ok: false, reason: "has_shop" };
        return { ok: false, reason: "failed", message: `Failed to create user profile: ${profileError.message}` };
    }
    return { ok: true, shop: { id: tenant.id, slug: tenant.slug, metadata: tenant.metadata ?? null, packId, trialEndsAt } };
}

export interface ShopSetup {
    /** The one-trial check in the database may have ended the trial already. */
    trialEndsAt: string;
    /** What could not be saved. The shop is made all the same. */
    errors: string[];
    /** Rows the shop cannot do without are missing: staff look at it. */
    halfMade: boolean;
}

/** The owner's membership, the trial's subscription, the wallet and this month's usage. Throws at the first that fails. */
async function saveShopRecords(db: ServiceClient, owner: ShopOwner, shop: CreatedShop): Promise<string> {
    const { error: memberError } = await db.from("tenant_members").insert({
        tenant_id: shop.id,
        user_id: owner.userId,
        role: "admin",
        status: "active",
        joined_at: new Date().toISOString(),
    });
    if (memberError) throw new Error(`tenant_members: ${memberError.message}`);

    // The one-trial check (Fermi B5) runs in the database when the store and
    // its owner are written, and may already have ended this trial: the
    // subscription follows the store's real trial end.
    const { data: trialRow, error: trialError } = await db.from("tenants").select("trial_ends_at").eq("id", shop.id).single();
    if (trialError) throw new Error(`trial end: ${trialError.message}`);
    const trialEndsAt: string = trialRow.trial_ends_at ?? shop.trialEndsAt;

    const { error: subError } = await db.from("subscriptions").insert({
        tenant_id: shop.id,
        plan: TRIAL_PLAN,
        status: "trialing",
        current_period_start: new Date().toISOString(),
        current_period_end: trialEndsAt,
    });
    if (subError) throw new Error(`subscription: ${subError.message}`);

    const { error: walletError } = await db.from("wallet").insert({ tenant_id: shop.id, balance_iqd: 0, threshold_iqd: 5000 });
    if (walletError) throw new Error(`wallet: ${walletError.message}`);

    const now = new Date();
    const { error: usageError } = await db.from("usage_tracking").upsert(
        {
            tenant_id: shop.id,
            year: now.getFullYear(),
            month: now.getMonth() + 1,
            orders_count: 0,
            orders_charged: 0,
            team_members_count: 1,
        },
        { onConflict: "tenant_id, year, month", ignoreDuplicates: true },
    );
    if (usageError) throw new Error(`usage_tracking: ${usageError.message}`);
    return trialEndsAt;
}

/** Everything around a shop that was just made. Never throws: what fails is reported and listed. */
export async function furnishShop(
    db: ServiceClient,
    owner: ShopOwner,
    shop: CreatedShop,
    /** `password`: the one the owner chose; none with Google. */
    { businessTypes, password }: { businessTypes: BusinessTypeId[]; password: string | null },
): Promise<ShopSetup> {
    const errors: string[] = [];
    let halfMade = false;
    let { trialEndsAt } = shop;

    // ── A weak password is kept; its owner is asked for a stronger one in a week ──
    // The account works without it, so a failure is reported, not a reason to hold the store.
    if (password !== null && passwordIsWeak(password)) {
        try {
            await recordPasswordStrength(db, owner.userId, password);
        } catch (reminderError) {
            reportOrderError(reminderError, { operation: "signup-password-reminder", tenantId: shop.id });
            errors.push("password_reminders");
        }
    }

    // ── Membership, subscription, wallet, usage ──
    // If any of these fail, the tenant is marked (metadata.signup_incomplete) for admin review.
    // We don't rollback: the user and tenant are already created and valuable.
    try {
        trialEndsAt = await saveShopRecords(db, owner, shop);
    } catch (setupErr) {
        halfMade = true;
        const errMsg = setupErr instanceof Error ? setupErr.message : "Unknown setup error";
        errors.push(errMsg);
        reportOrderError(new Error(`Signup left a half-made shop: ${errMsg}`), { operation: "signup-setup-incomplete", tenantId: shop.id });

        // Marked for admin review in metadata: a shop's status has no
        // "incomplete", and it stays on trial so its owner can use it
        // once the missing rows are there.
        const { error: markError } = await db
            .from("tenants")
            .update({ metadata: { ...shop.metadata, signup_incomplete: { at: new Date().toISOString(), error: errMsg } } })
            .eq("id", shop.id);
        if (markError) {
            reportOrderError(new Error(`Half-made shop not marked: ${markError.message}`), { operation: "signup-mark-incomplete", tenantId: shop.id });
            errors.push(`tenants.metadata: ${markError.message}`);
        }
    }

    // ── Starter attributes for what the store sells (B10) ──
    // A clothing shop opens its attributes screen to a size chart, a
    // furniture shop to its dimensions. Keys the onboarding wizard seeds
    // later are skipped there, never doubled. The store works without
    // them and the merchant can add the same set on the attributes
    // screen, so a failure is reported, not a reason to hold the store.
    const starterAttributes = mergeAttributeSets(...attributeTemplatesFor(businessTypes).map((template) => template.attributes));
    if (starterAttributes.length > 0) {
        const { error: attributesError } = await db
            .from("product_attribute_defs")
            .upsert(starterAttributes.map((attribute) => ({ ...attribute, tenant_id: shop.id })), ATTRIBUTE_DEFS_UPSERT);
        if (attributesError) {
            reportOrderError(new Error(`Starter attributes not saved: ${attributesError.message}`), { operation: "signup-starter-attributes", tenantId: shop.id });
            errors.push(`product_attribute_defs: ${attributesError.message}`);
        }
    }

    // ── The trade's starter categories ──
    // The published home page's tiles open them; without the rows every
    // new store's two largest tiles led to "page not found". The same rows
    // the onboarding wizard seeds, which skips the ones already here.
    const { error: categoriesError } = await db.from("categories").upsert(starterCategoryRows(shop.packId, shop.id), CATEGORIES_UPSERT);
    if (categoriesError) {
        reportOrderError(new Error(`Starter categories not saved: ${categoriesError.message}`), { operation: "signup-starter-categories", tenantId: shop.id });
        errors.push(`categories: ${categoriesError.message}`);
    }
    return { trialEndsAt, errors, halfMade };
}
