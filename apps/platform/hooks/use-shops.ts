"use client";

import { useRouter } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { supabase } from "@/lib/supabase";
import { settingsHref } from "@/lib/settings-sections";
import { useAuth } from "@/hooks/use-auth";
import { useLanguage } from "@/hooks/use-language";
import { useTenant } from "@/hooks/use-tenant";
import { usePlayApp } from "@/hooks/use-play-app";
import { toast } from "@/hooks/use-toast";
import {
    DEFAULT_TILL_RULES,
    tillRulesSchema,
    type ShopFormValues,
    type TillRules,
} from "@/lib/till/shop-forms";
import { branchStatusSchema, tillBranchesKey, type BranchStatus } from "@/lib/till/branch-room";

export interface Shop {
    id: string;
    name: string;
    address: string | null;
    phone: string | null;
    receipt_footer: string | null;
    /** The shop's own payment QR images, shown big on the pay screen. */
    fib_qr_url: string | null;
    zaincash_qr_url: string | null;
    /** Sales target for one day, IQD; null = no goal. */
    daily_goal: number | null;
    is_active: boolean;
    staff: string[]; // user ids
}

export interface TillMember {
    user_id: string;
    display_name: string;
    role: string;
    has_pin: boolean;
}

const keys = {
    shops: (tenantId: string | null) => ["till", "shops", tenantId] as const,
    rules: (tenantId: string | null) => ["till", "rules", tenantId] as const,
    members: (tenantId: string | null) => ["till", "members", tenantId] as const,
    chips: (tenantId: string | null) => ["till", "chips", tenantId] as const,
    events: (tenantId: string | null) => ["till", "events", tenantId] as const,
    branches: tillBranchesKey,
};

const tillEventSchema = z.object({
    id: z.string(),
    shop_id: z.string(),
    cashier_id: z.string(),
    approved_by: z.string().nullable(),
    kind: z.enum(["line_removed", "price_changed", "discount_approved", "payout", "refund"]),
    data: z.record(z.string(), z.unknown()),
    created_at: z.string(),
});
export type TillEvent = z.infer<typeof tillEventSchema>;

const chipIdsSchema = z.array(z.string().uuid()).nullable();

/** The store's shops with the people who work in each, oldest first. RLS keeps it to the caller's store. */
export function useShops() {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: keys.shops(tenantId),
        enabled: !!tenantId,
        queryFn: async (): Promise<Shop[]> => {
            const [shops, staff] = await Promise.all([
                supabase
                    .from("shops")
                    .select("id, name, address, phone, receipt_footer, fib_qr_url, zaincash_qr_url, daily_goal, is_active")
                    .eq("tenant_id", tenantId)
                    .order("created_at", { ascending: true }),
                supabase.from("shop_staff").select("shop_id, user_id").eq("tenant_id", tenantId),
            ]);
            if (shops.error) throw shops.error;
            if (staff.error) throw staff.error;
            type ShopRow = Omit<Shop, "staff">;
            type StaffRow = { shop_id: string; user_id: string };
            const byShop = new Map<string, string[]>();
            for (const row of (staff.data ?? []) as StaffRow[]) {
                byShop.set(row.shop_id, [...(byShop.get(row.shop_id) ?? []), row.user_id]);
            }
            return ((shops.data ?? []) as ShopRow[]).map((s) => ({ ...s, staff: byShop.get(s.id) ?? [] }));
        },
    });
}

/** The store's till rules, or the defaults until the owner saves them once. */
export function useTillRules() {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: keys.rules(tenantId),
        enabled: !!tenantId,
        queryFn: async (): Promise<TillRules> => {
            const { data, error } = await supabase
                .from("till_settings")
                .select(
                    "cashier_discount_pct, pay_later_default_limit, commission_pct, return_days, lock_after_minutes, pin_for_refunds, whatsapp_receipt_default, payout_pin_above",
                )
                .eq("tenant_id", tenantId)
                .maybeSingle();
            if (error) throw error;
            if (!data) return DEFAULT_TILL_RULES;
            // numeric columns arrive as strings or numbers depending on the driver; read them as numbers.
            const row = data as Record<string, unknown>;
            return tillRulesSchema.parse({
                ...row,
                cashier_discount_pct: row.cashier_discount_pct === null ? null : Number(row.cashier_discount_pct),
                commission_pct: Number(row.commission_pct),
                pay_later_default_limit: Number(row.pay_later_default_limit),
                payout_pin_above: Number(row.payout_pin_above),
            });
        },
    });
}

/** Active team members with whether each has set a till PIN. */
export function useTillMembers() {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: keys.members(tenantId),
        enabled: !!tenantId,
        queryFn: async (): Promise<TillMember[]> => {
            const [members, pins] = await Promise.all([
                supabase
                    .from("tenant_members")
                    // Two FKs to user_profiles (user_id + invited_by): the embed must name the constraint.
                    .select("user_id, role, user_profiles!tenant_members_user_id_fkey(display_name)")
                    .eq("tenant_id", tenantId)
                    .eq("status", "active"),
                supabase.rpc("till_pin_status", { p_tenant_id: tenantId }),
            ]);
            if (members.error) throw members.error;
            if (pins.error) throw pins.error;
            type Profile = { display_name: string | null };
            type Row = { user_id: string; role: string; user_profiles: Profile | Profile[] | null };
            const withPin = new Set(
                ((pins.data ?? []) as { user_id: string; has_pin: boolean }[]).filter((p) => p.has_pin).map((p) => p.user_id),
            );
            return ((members.data ?? []) as unknown as Row[])
                .map((r) => {
                    const p = Array.isArray(r.user_profiles) ? r.user_profiles[0] : r.user_profiles;
                    return { user_id: r.user_id, display_name: p?.display_name?.trim() || "—", role: r.role, has_pin: withPin.has(r.user_id) };
                })
                .sort((a, b) => a.display_name.localeCompare(b.display_name));
        },
    });
}

/**
 * The plan's POS branches: how many are open, the limit shop_branch_guard
 * checks, and what one more costs. Read before the add-shop form opens, so a
 * merchant with no branch left hears the cost instead of filling a form that
 * fails (C4).
 */
export function useTillBranches(enabled: boolean) {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: keys.branches(tenantId),
        enabled: enabled && !!tenantId,
        queryFn: async (): Promise<BranchStatus> => {
            const { data, error } = await supabase.rpc("till_branch_status", { p_tenant_id: tenantId });
            if (error) throw error;
            return branchStatusSchema.parse(data);
        },
    });
}

function useInvalidate() {
    const qc = useQueryClient();
    const { tenantId } = useAuth();
    return (which: keyof typeof keys) => qc.invalidateQueries({ queryKey: keys[which](tenantId) });
}

/**
 * The plan has no room for another open POS branch: shop_branch_guard raises
 * PT402 with hint BRANCH_LIMIT when a shop is added or switched back on
 * (Fermi B1). More branches are an add-on on the billing page.
 */
export function isBranchLimitError(err: unknown): boolean {
    return typeof err === "object" && err !== null && "hint" in err && err.hint === "BRANCH_LIMIT";
}

/**
 * What to tell a merchant who hit the branch limit. Start includes no POS
 * branch and sells none as an add-on, so it points to a bigger plan; Team and
 * Business can buy one more branch on the billing page.
 */
export function branchLimitMessageKey(plan: string | null | undefined): "shops.branchLimit" | "shops.branchLimit.starter" {
    return plan === "starter" ? "shops.branchLimit.starter" : "shops.branchLimit";
}

/**
 * Shows the branch-limit message with a button to the billing page, where the
 * merchant adds a branch or moves plan; without it the toast was a dead end.
 * Google Play's copy of the app sells neither, so there the message stands alone.
 */
export function useBranchLimitToast(): () => void {
    const { t } = useLanguage();
    const { data: tenant } = useTenant();
    const router = useRouter();
    const playApp = usePlayApp();
    return () =>
        toast({
            title: playApp
                ? t(tenant?.plan === "starter" ? "androidApp.play.branchLimitStarter" : "androidApp.play.branchLimit")
                : t(branchLimitMessageKey(tenant?.plan)),
            variant: "error",
            ...(playApp ? {} : { action: { label: t("shops.branchLimit.open"), onClick: () => router.push(settingsHref("billing")) } }),
        });
}

/** Adds a shop, or edits one when `id` is given, and sets who works there. */
export function useSaveShop() {
    const { tenantId } = useAuth();
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: async (input: { id?: string; values: ShopFormValues; staff: string[]; previousStaff: string[] }) => {
            if (!tenantId) throw new Error("no store");
            let shopId = input.id;
            if (shopId) {
                const { error } = await supabase.from("shops").update(input.values).eq("id", shopId).eq("tenant_id", tenantId);
                if (error) throw error;
            } else {
                const { data, error } = await supabase
                    .from("shops")
                    .insert({ ...input.values, tenant_id: tenantId })
                    .select("id")
                    .single();
                if (error) throw error;
                shopId = (data as { id: string }).id;
            }
            const added = input.staff.filter((u) => !input.previousStaff.includes(u));
            const removed = input.previousStaff.filter((u) => !input.staff.includes(u));
            if (added.length) {
                const { error } = await supabase
                    .from("shop_staff")
                    .insert(added.map((user_id) => ({ shop_id: shopId, user_id, tenant_id: tenantId })));
                if (error) throw error;
            }
            if (removed.length) {
                const { error } = await supabase
                    .from("shop_staff")
                    .delete()
                    .eq("shop_id", shopId)
                    .eq("tenant_id", tenantId)
                    .in("user_id", removed);
                if (error) throw error;
            }
        },
        onSuccess: () => invalidate("shops"),
        // A new shop takes a branch; a refused one means the count on screen was old.
        onSettled: () => invalidate("branches"),
    });
}

/** Switches a shop off or back on. Shops are never deleted: their sales keep pointing at them. */
export function useSetShopActive() {
    const { tenantId } = useAuth();
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: async ({ id, active }: { id: string; active: boolean }) => {
            const { error } = await supabase.from("shops").update({ is_active: active }).eq("id", id).eq("tenant_id", tenantId);
            if (error) throw error;
        },
        onSuccess: () => invalidate("shops"),
        onSettled: () => invalidate("branches"),
    });
}

export function useSaveTillRules() {
    const { tenantId } = useAuth();
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: async (rules: TillRules) => {
            if (!tenantId) throw new Error("no store");
            const parsed = tillRulesSchema.parse(rules);
            const { error } = await supabase.from("till_settings").upsert({ tenant_id: tenantId, ...parsed }, { onConflict: "tenant_id" });
            if (error) throw error;
        },
        onSuccess: () => invalidate("rules"),
    });
}

/**
 * Which categories show as buttons on the till, in order. null means the till
 * shows every visible category with products, in the store's own order.
 */
export function useTillChips() {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: keys.chips(tenantId),
        enabled: !!tenantId,
        queryFn: async (): Promise<string[] | null> => {
            const { data, error } = await supabase.from("till_settings").select("chip_category_ids").eq("tenant_id", tenantId).maybeSingle();
            if (error) throw error;
            return chipIdsSchema.parse(data?.chip_category_ids ?? null);
        },
    });
}

export function useSaveTillChips() {
    const { tenantId } = useAuth();
    const qc = useQueryClient();
    return useMutation({
        mutationFn: async (ids: string[] | null) => {
            if (!tenantId) throw new Error("no store");
            const chip_category_ids = chipIdsSchema.parse(ids);
            const { error } = await supabase.from("till_settings").upsert({ tenant_id: tenantId, chip_category_ids }, { onConflict: "tenant_id" });
            if (error) throw error;
        },
        onSuccess: () => {
            void qc.invalidateQueries({ queryKey: keys.chips(tenantId) });
            void qc.invalidateQueries({ queryKey: ["till", "overview"] });
        },
    });
}

/** The till log: removed items, price changes, manager OKs and pay-outs, newest first. */
const clockRowSchema = z.object({
    id: z.string(),
    shop_id: z.string(),
    user_id: z.string(),
    clock_in: z.string(),
    clock_out: z.string().nullable(),
    auto_closed: z.boolean(),
});
export type TillClockRow = z.infer<typeof clockRowSchema>;

/** Clock-ins and outs at the tills over the last 7 days, newest first. RLS shows owners everyone. */
export function useTillClockWeek() {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: ["till", "clock", tenantId],
        enabled: !!tenantId,
        staleTime: 60_000,
        queryFn: async (): Promise<TillClockRow[]> => {
            const since = new Date(Date.now() - 7 * 86_400_000).toISOString();
            const { data, error } = await supabase
                .from("till_clock")
                .select("id, shop_id, user_id, clock_in, clock_out, auto_closed")
                .eq("tenant_id", tenantId)
                .gte("clock_in", since)
                .order("clock_in", { ascending: false })
                .limit(500);
            if (error) throw error;
            return z.array(clockRowSchema).parse(data);
        },
    });
}

export function useTillEvents() {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: keys.events(tenantId),
        enabled: !!tenantId,
        queryFn: async (): Promise<TillEvent[]> => {
            const { data, error } = await supabase
                .from("till_events")
                .select("id, shop_id, cashier_id, approved_by, kind, data, created_at")
                .eq("tenant_id", tenantId)
                .order("created_at", { ascending: false })
                .limit(60);
            if (error) throw error;
            return z.array(tillEventSchema).parse(data ?? []);
        },
    });
}

export function useSetMyPin() {
    const { tenantId } = useAuth();
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: async (pin: string) => {
            const { error } = await supabase.rpc("set_my_till_pin", { p_tenant_id: tenantId, p_pin: pin });
            if (error) throw error;
        },
        onSuccess: () => invalidate("members"),
    });
}

export function useClearPin() {
    const { tenantId } = useAuth();
    const invalidate = useInvalidate();
    return useMutation({
        mutationFn: async (userId: string) => {
            const { error } = await supabase.rpc("clear_till_pin", { p_tenant_id: tenantId, p_user_id: userId });
            if (error) throw error;
        },
        onSuccess: () => invalidate("members"),
    });
}

const insightsSchema = z.object({
    days: z.number(),
    hours: z.array(z.object({ shop_id: z.string(), dow: z.number().int(), hour: z.number().int(), sales: z.number().int(), total: z.number() })),
    shop_top: z.array(z.object({ name: z.string(), pieces: z.number().int() })),
    online_top: z.array(z.object({ name: z.string(), pieces: z.number().int() })),
});
export type ShopInsights = z.infer<typeof insightsSchema>;

/** Busy hours per shop and shop vs online best sellers, over the last `days` days. */
export function useShopInsights(days: number) {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: ["shops", "insights", tenantId, days],
        enabled: !!tenantId,
        staleTime: 5 * 60_000,
        queryFn: async (): Promise<ShopInsights> => {
            const { data, error } = await supabase.rpc("shop_insights", { p_days: days });
            if (error) throw error;
            return insightsSchema.parse(data);
        },
    });
}

const liveShopSchema = z.object({
    id: z.string(),
    name: z.string(),
    daily_goal: z.number().nullable(),
    sales: z.number().int(),
    total: z.number(),
    last_sale_at: z.string().nullable(),
    cash_in: z.number(),
    payouts: z.number(),
    on_till: z.array(z.string()),
    clocked_in: z.array(z.string()),
});
export type LiveShop = z.infer<typeof liveShopSchema>;

/** Each active shop right now (Baghdad day): sales, cash taken, who is on the till and clocked in. Owners and managers only. */
export function useShopsLive(enabled: boolean) {
    const { tenantId } = useAuth();
    return useQuery({
        queryKey: ["shops", "live", tenantId],
        enabled: enabled && !!tenantId,
        refetchInterval: 30_000,
        queryFn: async (): Promise<LiveShop[]> => {
            const { data, error } = await supabase.rpc("shops_live");
            if (error) throw error;
            return z.array(liveShopSchema).parse(data);
        },
    });
}
