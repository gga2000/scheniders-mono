import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { SHOP_IDENTITY_COLUMNS, type ShopIdentityRow } from "@scheniders/shared";
import { planSwitchesSchema, type PlanSwitches } from "@scheniders/shared/plan-features";
import { guideProgressSchema, GUIDE_PROGRESS_COLUMNS, type GuideProgress } from "@/lib/merchant-guide/progress";
import type { GuideEventRow } from "@/lib/merchant-guide/daily";
import { NOTIFICATION_SWITCHES, type SwitchRow } from "@/lib/notification-switches";
import type { PlanTier } from "@/lib/tenant";

/**
 * The reads the app's frame (header, sidebar, banners, bell) makes on every
 * page, each with the query key its hook uses. The hooks run them in the
 * browser; the first-load read (lib/boot/frame.ts) runs the same ones on the
 * server, as the user, so a page opens with one answer instead of a request
 * and a CORS preflight for each.
 *
 * Every read runs under RLS with the client it is given, and those about a
 * shop name it: RLS alone returns every shop the user belongs to.
 */

// ── The shop's own row ──────────────────────────────────────────────

/** The current shop, as every small reader of its row needs it (hooks/use-tenant.ts). */
export interface TenantRow extends ShopIdentityRow {
    id: string;
    /** Storefront subdomain (`{slug}.usefermi.com`). */
    slug: string;
    status: string;
    trial_ends_at: string | null;
    plan: PlanTier | null;
    restrictions: {
        paused_until?: string | null;
        paused_at?: string | null;
        reason?: string | null;
        blocks?: Record<string, boolean>;
    } | null;
    display_id: number | null;
    /** The demo store (Fermi B13): invented data for screen recordings. */
    is_demo: boolean;
    /** Sells to shops too: the menu's «الجملة» group and its pages (app/wholesale) are on. */
    wholesale_on: boolean;
    created_at: string;
    /** What the store sells, ticked at signup (Fermi B10); empty for older stores. */
    business_types: string[];
    city?: string | null;
    /** The account's WhatsApp number (store_config.contact.whatsapp_number). */
    whatsapp?: string | null;
    /** The live store's own (store_config_v2.commerce.whatsapp_number): its buttons open this one first (lib/shop-whatsapp.ts). */
    store_whatsapp?: string | null;
    /** The language the store opens in (store_config_v2.default_locale); null = Arabic. */
    store_locale?: string | null;
    /** The store's main colour (store_config_v2.brand_kit.colors.primary). */
    store_colour?: string | null;
    /** The published booking rules (store_config_v2.commerce.booking), unchecked. */
    booking?: unknown;
}

// JSON paths, so the store config (tens of KB on a built-out store) never
// crosses the wire for a few short fields.
const TENANT_COLUMNS = `id, slug, status, trial_ends_at, plan, restrictions, display_id, is_demo, wholesale_on, created_at, business_types, city, ${SHOP_IDENTITY_COLUMNS}, whatsapp:store_config->contact->>whatsapp_number, store_whatsapp:store_config_v2->commerce->>whatsapp_number, booking:store_config_v2->commerce->booking, store_locale:store_config_v2->>default_locale, store_colour:store_config_v2->brand_kit->colors->>primary`;

export const tenantKey = (tenantId: string | null) => ["tenant", tenantId] as const;

export async function readTenant(client: SupabaseClient, tenantId: string): Promise<TenantRow | null> {
    const { data, error } = await client.from("tenants").select(TENANT_COLUMNS).eq("id", tenantId).maybeSingle();
    if (error) throw error;
    return data as TenantRow | null;
}

// ── Plan and billing ────────────────────────────────────────────────

/** Carries the shop's plan and status, so an upgrade, a trial that ends or a pause reads the switches again at once. */
export const planSwitchesKey = (tenantId: string | null, tenant: Pick<TenantRow, "plan" | "status" | "is_demo"> | null | undefined) =>
    ["plan-switches", tenantId, tenant?.plan ?? null, tenant?.status ?? null, tenant?.is_demo ?? null] as const;

export async function readPlanSwitches(client: SupabaseClient, tenantId: string): Promise<PlanSwitches> {
    const { data, error } = await client.rpc("my_plan_switches", { p_tenant_id: tenantId });
    if (error) throw error;
    return planSwitchesSchema.parse(data);
}

/**
 * The shop's billing lock (handoff A1), as billing_lock_status returns it
 * (20261116014641_billing_lock_instead_of_suspend.sql). A shop whose trial
 * ended, or whose month could not be paid, is locked: orders, shipping and
 * paying stay open, everything else shows the lock screen, and the storefront
 * takes `orders_left` more orders before it pauses. After a trial, orders typed
 * in by hand use the same number.
 */
const billingLockSchema = z.object({
    locked: z.boolean(),
    reason: z.enum(["trial_ended", "unpaid"]).nullable(),
    since: z.string().nullable(),
    orders_left: z.number().int().nullable(),
    allowance: z.number().int(),
    plan: z.string().nullable(),
    price_iqd: z.coerce.number(),
    /** Only for the shop's admins. */
    balance_iqd: z.coerce.number().nullable(),
    /**
     * What the shop spends from its wallet a day: its last 7 days of
     * delivered-order fees and WhatsApp messages over 7 (Fermi B3 part 2).
     * Only for the shop's admins.
     */
    daily_spend_iqd: z.coerce.number().nullable().default(null),
    can_pay: z.boolean(),
    /**
     * The trial was ended because the shop matched an earlier store of the
     * same merchant (Fermi B5: one free trial per merchant). Only a yes/no:
     * the shop is never told which store or why.
     */
    previous_store: z.boolean().default(false),
    /** Renewal is switched off: the paid month ends and is not charged. */
    renewal_off: z.boolean().default(false),
    /**
     * What a delivered order takes from this shop now (plan_order_fee): the fee
     * in force when its paid month started, which a price change since does not
     * reach. Null until 20261224162337 is live; then the plan's own price stands in.
     */
    order_fee_iqd: z.coerce.number().nullable().default(null),
});
export type BillingLock = z.infer<typeof billingLockSchema>;

export const billingLockKey = (tenantId: string | null) => ["billing_lock", tenantId] as const;

export async function readBillingLock(client: SupabaseClient, tenantId: string): Promise<BillingLock> {
    const { data, error } = await client.rpc("billing_lock_status", { p_tenant_id: tenantId });
    if (error) throw error;
    return billingLockSchema.parse(data);
}

// ── Settings and team ───────────────────────────────────────────────

/** What a setting reads as before the shop saves it; only keys something in the app reads live here. */
export const DEFAULT_SETTINGS: Record<string, unknown> = {
    print_settings: { fragile_warning: false, no_open_warning: false },
};

export const appSettingsKey = (tenantId: string | null) => ["app-settings", tenantId] as const;

/** The shop's settings by key, over the defaults. */
export async function readAppSettings(client: SupabaseClient, tenantId: string): Promise<Record<string, unknown>> {
    // RLS returns every shop the user belongs to (and a look-only support
    // view's shop too), so keep to the open shop: otherwise the last shop's
    // row wins for each key.
    const { data, error } = await client.from("app_settings").select("key, value").eq("tenant_id", tenantId);
    if (error) throw error;
    const settings: Record<string, unknown> = { ...DEFAULT_SETTINGS };
    for (const row of (data ?? []) as { key: string; value: unknown }[]) settings[row.key] = row.value;
    return settings;
}

export interface TenantMember {
    user_id: string;
    display_name: string;
    avatar_url: string | null;
    role: string;
}

export const tenantMembersKey = (tenantId: string | null) => ["chat", "tenant-members", tenantId] as const;

/** The shop's active members with their profile (hooks/chat/use-tenant-members.ts). */
export async function readTenantMembers(client: SupabaseClient, tenantId: string): Promise<TenantMember[]> {
    const { data, error } = await client
        .from("tenant_members")
        // tenant_members has TWO FKs to user_profiles (user_id + invited_by),
        // so the embed MUST name the constraint or PostgREST errors on ambiguity.
        .select("user_id, status, user_profiles!tenant_members_user_id_fkey(display_name, avatar_url, role)")
        .eq("tenant_id", tenantId)
        .eq("status", "active");
    if (error) throw error;
    // The client is untyped here, so the embedded relation comes back as
    // `unknown`; cast to a narrow row shape and normalize.
    type Profile = { display_name: string | null; avatar_url: string | null; role: string | null };
    type Row = { user_id: string; user_profiles: Profile | Profile[] };
    return ((data ?? []) as unknown as Row[]).map((r) => {
        const p = Array.isArray(r.user_profiles) ? r.user_profiles[0] : r.user_profiles;
        return {
            user_id: r.user_id,
            display_name: p?.display_name ?? "Teammate",
            avatar_url: p?.avatar_url ?? null,
            role: p?.role ?? "member",
        };
    });
}

// ── This person's alerts ────────────────────────────────────────────

/** The push preference that covers every category; per-category rows live alongside it. */
export const ALL_CATEGORIES = "*";

export const notificationPrefsKey = (userId: string | undefined, tenantId: string | null | undefined) => ["notification-prefs", userId, tenantId] as const;

export async function readNotificationPrefs(client: SupabaseClient, userId: string, tenantId: string): Promise<SwitchRow[]> {
    const { data, error } = await client
        .from("notification_prefs")
        .select("category,push,phone")
        .eq("user_id", userId)
        .eq("tenant_id", tenantId)
        .in("category", [...NOTIFICATION_SWITCHES]);
    if (error) throw error;
    return data ?? [];
}

export const pushPrefKey = (userId: string | undefined, tenantId: string | null | undefined) => ["notification-push-pref", userId, tenantId] as const;

/** Whether this person's push is on. No row means nothing has been muted yet. */
export async function readPushPref(client: SupabaseClient, userId: string, tenantId: string): Promise<boolean> {
    const { data, error } = await client
        .from("notification_prefs")
        .select("push")
        .eq("user_id", userId)
        .eq("tenant_id", tenantId)
        .eq("category", ALL_CATEGORIES)
        .maybeSingle();
    if (error) throw error;
    return data ? data.push : true;
}

export interface QuietHoursRow {
    quiet_hours_enabled: boolean | null;
    quiet_start: number | null;
    quiet_end: number | null;
}

export const notificationSettingsKey = (userId: string | undefined, tenantId: string | null | undefined) => ["notification-settings", userId, tenantId] as const;

export async function readNotificationSettings(client: SupabaseClient, userId: string, tenantId: string): Promise<QuietHoursRow | null> {
    const { data, error } = await client
        .from("notification_settings")
        .select("quiet_hours_enabled,quiet_start,quiet_end")
        .eq("user_id", userId)
        .eq("tenant_id", tenantId)
        .maybeSingle();
    if (error) throw error;
    return data;
}

export const pushSignUpsKey = (userId: string | undefined) => ["push-subscription-origins", userId] as const;

/** Push sign-ups this person has anywhere, by the address each was made on. */
export async function readPushSignUps(client: SupabaseClient, userId: string): Promise<{ origin: string | null; endpoint: string }[]> {
    const { data, error } = await client.from("chat_push_subscriptions").select("origin, endpoint").eq("user_id", userId);
    if (error) throw error;
    return data ?? [];
}

export const passwordReminderKey = (userId: string | null) => ["password-reminder", userId] as const;

/** Whether this person is due a line asking for a stronger password. RLS shows only their own. */
export async function readPasswordReminderDue(client: SupabaseClient): Promise<boolean> {
    const { data, error } = await client.from("password_reminders").select("remind_at").maybeSingle();
    if (error) throw error;
    return data !== null && Date.parse(data.remind_at) <= Date.now();
}

// ── The setup guide ─────────────────────────────────────────────────

export const guideProgressKey = (tenantId: string, userId: string) => ["merchant-guide-progress", tenantId, userId] as const;

export async function readGuideProgress(client: SupabaseClient, tenantId: string, userId: string): Promise<GuideProgress | null> {
    const { data, error } = await client
        .from("merchant_guide_progress")
        .select(GUIDE_PROGRESS_COLUMNS)
        .eq("tenant_id", tenantId)
        .eq("user_id", userId)
        .maybeSingle();
    if (error) throw error;
    return data ? guideProgressSchema.parse(data) : null;
}

const guideEventsSchema = z.array(z.object({ event: z.string(), created_at: z.string() }));

export const guideEventsKey = (tenantId: string, userId: string) => ["merchant-guide-events", tenantId, userId] as const;

export async function readGuideEvents(client: SupabaseClient, tenantId: string, userId: string): Promise<GuideEventRow[]> {
    const { data, error } = await client
        .from("merchant_guide_events")
        .select("event, created_at")
        .eq("tenant_id", tenantId)
        .eq("user_id", userId);
    if (error) throw error;
    return guideEventsSchema.parse(data);
}
