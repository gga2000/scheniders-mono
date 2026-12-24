"use client";

import { useState, useCallback, useMemo, useEffect, useRef, useLayoutEffect } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase, type Order, type RejectionReason, type MessageTemplate } from "@/lib/supabase";
import { normalizePhoneForSearch } from "@/lib/order-utils";
import { useAuth } from "@/components/auth/auth-provider";
import { computeCustomerOrderCounts, findOrderDuplicates } from "@/lib/order-duplicates";
import { useCustomerOrderCounts } from "@/hooks/use-customer-order-counts";
import { useOrdersListSettledOnce } from "@/hooks/orders-list-coverage";
import {
    sumRealizedRevenue,
    sumRealizedRevenueForDay,
    countRealizedForDay,
    todayBaghdadDayKey,
    recentBaghdadDayKeys,
} from "@/lib/order-revenue";
import { addToBlacklist as addBlacklistEntry, removeFromBlacklist as removeBlacklistEntry } from "@/lib/blacklist";

// =============================================
// ORDER AUXILIARY HOOK
// Manages reference data (rejection reasons,
// message templates, blacklist), customer
// history helpers, and analytics/stats.
// =============================================

interface UseOrderAuxiliaryOptions {
    orders: Order[];
    archivedOrders: Order[];
    /** Server search matches, which may lie outside the loaded window; their customers need counts too. */
    searchOrders?: Order[] | null;
}

export interface BlacklistEntry {
    phone: string;
    reason: string;
    notes?: string | null;
    added_by?: string | null;
}

const blacklistKey = (tenantId: string | null) => ["order-blacklist", tenantId] as const;

export function useOrderAuxiliary({ orders, archivedOrders, searchOrders }: UseOrderAuxiliaryOptions) {
    const { user, profile, tenantId } = useAuth();
    const queryClient = useQueryClient();

    // =============================================
    // REFERENCE DATA STATE
    // =============================================

    const [auxData, setAuxData] = useState<{
        rejectionReasons: RejectionReason[];
        messageTemplates: MessageTemplate[];
    }>({
        rejectionReasons: [],
        messageTemplates: [],
    });

    // The blacklist marks cards, so it loads with the tenant. Reject reasons
    // and message templates are read only when a menu or the template panel
    // opens, so they wait for the list: on a cold load they were two of ~17
    // requests racing the list's own (see useOrdersListSettledOnce).
    const listSettled = useOrdersListSettledOnce();

    // A query, not a one-shot read: a dropped read is retried, and again when
    // the merchant comes back to the tab. Without it one failed read left every
    // blocked customer unmarked until the page was reloaded.
    const { data: blacklist, isLoadingError: blacklistFailed, refetch: refetchBlacklist } = useQuery({
        queryKey: blacklistKey(tenantId),
        enabled: !!tenantId,
        // A number blocked on the customers pages must be marked on the way back here.
        refetchOnMount: "always",
        refetchOnWindowFocus: true,
        queryFn: async (): Promise<BlacklistEntry[]> => {
            if (!tenantId) return [];
            const { data, error } = await supabase
                .from("blacklist")
                .select("phone, reason, notes, added_by")
                .eq("tenant_id", tenantId);
            if (error) throw error;
            return data ?? [];
        },
    });
    // ARCH-4: keyed on the normalized phone, not the raw stored string. Lookups
    // come from the New order window via normalizeIraqiPhone ("07…") while
    // entries were stored in whatever shape the caller happened to pass, so a
    // blocked customer saved as "+964…" or "7…" would never have matched.
    const blacklistMap = useMemo(
        () => new Map((blacklist ?? []).map((b) => [normalizePhoneForSearch(b.phone), b])),
        [blacklist],
    );
    const retryBlacklist = useCallback(() => {
        void refetchBlacklist();
    }, [refetchBlacklist]);

    /** Shows a block or unblock at once, then reads the list again. */
    function patchBlacklist(patch: (rows: BlacklistEntry[]) => BlacklistEntry[]) {
        const key = blacklistKey(tenantId);
        // A list that never arrived stays missing: a list of one would pass for the whole.
        queryClient.setQueryData<BlacklistEntry[]>(key, (rows) => rows && patch(rows));
        void queryClient.invalidateQueries({ queryKey: key });
    }

    useEffect(() => {
        const mounted = { value: true };
        async function fetchMenus() {
            try {
                const [reasonsRes, templatesRes] = await Promise.all([
                    supabase.from("order_reasons").select("*").eq("is_active", true).eq("kind", "reject").order("sort_order"),
                    supabase.from("message_templates").select("*").eq("is_active", true).order("sort_order"),
                ]);
                if (mounted.value) {
                    setAuxData(prev => ({
                        ...prev,
                        rejectionReasons: reasonsRes.data || [],
                        messageTemplates: templatesRes.data || [],
                    }));
                }
            } catch (err) {
                console.error("Error fetching reasons and templates:", err);
            }
        }

        if (tenantId && listSettled) {
            fetchMenus();
        }

        return () => { mounted.value = false; };
    }, [tenantId, listSettled]);

    function isBlacklisted(phone: string): boolean {
        return blacklistMap.has(normalizePhoneForSearch(phone));
    }

    function getBlacklistEntry(phone: string): BlacklistEntry | null {
        return blacklistMap.get(normalizePhoneForSearch(phone)) ?? null;
    }

    async function addToBlacklist(phone: string, reason: string, notes?: string): Promise<void> {
        if (!tenantId) throw new Error("No active store");
        const addedBy = profile?.display_name || user?.email || null;
        const entry: BlacklistEntry = { phone: normalizePhoneForSearch(phone), reason, notes: notes || null, added_by: addedBy };
        await addBlacklistEntry({ tenantId, phone, reason, notes, addedBy });
        patchBlacklist((rows) => [...rows.filter((r) => normalizePhoneForSearch(r.phone) !== entry.phone), entry]);
    }

    async function removeFromBlacklist(phone: string): Promise<void> {
        if (!tenantId) throw new Error("No active store");
        await removeBlacklistEntry(tenantId, phone);
        const removed = normalizePhoneForSearch(phone);
        patchBlacklist((rows) => rows.filter((r) => normalizePhoneForSearch(r.phone) !== removed));
    }

    // =============================================
    // CUSTOMER HELPERS
    // =============================================

    const getCustomerArchivedCount = useCallback((phone: string) => {
        if (!phone) return 0;
        // ARCH-4: was stripping spaces only, a third normalization inside this
        // one file, so an archived order stored as "+964…" did not count towards
        // a customer looked up as "07…". Uses the shared normalizer like the
        // history and duplicate helpers below.
        const normalized = normalizePhoneForSearch(phone);
        if (!normalized) return 0;
        return archivedOrders.filter(o =>
            o.is_archived && normalizePhoneForSearch(o.phone) === normalized
        ).length;
    }, [archivedOrders]);

    // The loaded orders by phone and by id. Every card the list scrolls in asks
    // for its customer's history and duplicates; walking the whole list (and
    // normalizing every phone in it) per card was a third of the time a scroll
    // spent drawing cards.
    const ordersByPhone = useMemo(() => {
        const byPhone = new Map<string, Order[]>();
        for (const order of orders) {
            const phone = normalizePhoneForSearch(order.phone);
            const same = byPhone.get(phone);
            if (same) same.push(order);
            else byPhone.set(phone, [order]);
        }
        return byPhone;
    }, [orders]);
    const ordersById = useMemo(() => new Map(orders.map((order) => [order.id, order])), [orders]);

    // Test orders (the guide's practice, the merchant's own store tests) carry
    // made-up numbers like 0770 000 0001 that a merchant's hand-typed tries
    // reuse, so a test order never stands for a real customer's earlier order,
    // nor the other way round (new-merchant test, 29 Nov: a real order showed
    // «طلب سابق #TEST-…»).
    function getCustomerHistory(order: Pick<Order, "phone" | "is_test">): Order[] {
        const isTest = order.is_test === true;
        return (ordersByPhone.get(normalizePhoneForSearch(order.phone)) ?? [])
            .filter((o) => !o.is_return && (o.is_test === true) === isTest)
            .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
    }

    // Counted over the loaded rows (lib/order-duplicates.ts), which since the
    // fetch is windowed only see the active date range. The server count
    // (public.get_customer_order_counts, the same rules over the whole book) is
    // the real number; the loaded rows only cover the moment before it arrives
    // and an order that landed after it was fetched, so the larger of the two wins.
    const customerOrderCountsMap = useMemo(
        () => computeCustomerOrderCounts(orders),
        [orders],
    );
    const countedOrders = useMemo(
        () => (searchOrders && searchOrders.length > 0 ? [...orders, ...searchOrders] : orders),
        [orders, searchOrders],
    );
    const serverOrderCounts = useCustomerOrderCounts(countedOrders, orders.length);

    const getCustomerOrderCount = useCallback((phone: string, _currentOrderId?: string): number => {
        const normalizedPhone = normalizePhoneForSearch(phone);
        return Math.max(
            serverOrderCounts?.get(normalizedPhone) ?? 0,
            customerOrderCountsMap.get(normalizedPhone) ?? 0,
        );
    }, [customerOrderCountsMap, serverOrderCounts]);

    function getDuplicatesForOrder(orderId: string): Order[] {
        const order = ordersById.get(orderId);
        if (!order) return [];
        // Algorithm lives in lib/order-duplicates.ts so it is unit-testable and
        // provably equivalent to public.get_order_duplicate_flags, which takes
        // over once the order fetch is windowed.
        // A duplicate has the same phone, so only that customer's orders are compared.
        return findOrderDuplicates(order, ordersByPhone.get(normalizePhoneForSearch(order.phone)) ?? []) as Order[];
    }

    function hasDuplicates(orderId: string): boolean {
        return getDuplicatesForOrder(orderId).length > 0;
    }

    function getCustomerOrders(phone: string): Order[] {
        const normalizedPhone = normalizePhoneForSearch(phone);
        if (!normalizedPhone) return [];
        return [...(ordersByPhone.get(normalizedPhone) ?? [])];
    }

    // =============================================
    // ANALYTICS / STATS
    // =============================================

    const revenueTrends = useMemo(() => {
        // Bucketed on the Baghdad day the revenue was realized, not the day the
        // order was created, and no longer counting `confirmed` — an order that
        // has not shipped — as revenue. See lib/order-revenue for the numbers.
        return recentBaghdadDayKeys(7).map(dayKey => ({
            date: new Date(`${dayKey}T00:00:00.000Z`).toLocaleDateString("en-GB", {
                weekday: "short",
                timeZone: "UTC",
            }),
            revenue: sumRealizedRevenueForDay(orders, dayKey),
            orders: countRealizedForDay(orders, dayKey),
        }));
    }, [orders]);

    const velocityMetrics = useMemo(() => {
        const confirmedOrders = orders.filter(o => o.status === "confirmed" || o.status === "delivered");
        const deliveredOrders = orders.filter(o => o.status === "delivered");

        return {
            avgNewToConfirmed: confirmedOrders.length > 0 ? "~2h" : "N/A",
            avgConfirmedToDelivered: deliveredOrders.length > 0 ? "~24h" : "N/A",
            totalProcessed: deliveredOrders.length,
            pendingCount: orders.filter(o => o.status === "new" || o.status === "contacted").length,
        };
    }, [orders]);

    const peakTime = useMemo(() => {
        if (orders.length === 0) return "N/A";
        const hourCounts: Record<number, number> = {};
        orders.forEach(o => {
            const hour = new Date(o.created_at).getHours();
            hourCounts[hour] = (hourCounts[hour] || 0) + 1;
        });

        let maxHour = 0;
        let maxCount = 0;
        Object.entries(hourCounts).forEach(([h, count]) => {
            if (count > maxCount) {
                maxCount = count;
                maxHour = parseInt(h);
            }
        });

        const ampm = maxHour >= 12 ? 'PM' : 'AM';
        const displayHour = maxHour % 12 || 12;
        return `${displayHour} ${ampm}`;
    }, [orders]);

    const stats = useMemo(() => ({
        totalOrders: orders.length,
        todayOrders: orders.filter((o) => {
            const today = new Date().toDateString();
            return new Date(o.created_at).toDateString() === today;
        }).length,
        // One realized-revenue definition, shared with the profit engine: goods
        // delivered or completed, returns excluded. Previously `delivered` only,
        // which dropped every order that had moved on to `completed`.
        totalRevenue: sumRealizedRevenue(orders),
        // Bucketed on the Baghdad day the money was earned. Bucketing on
        // `created_at` put 23.3% of a 30-day period's revenue on the wrong day.
        todayRevenue: sumRealizedRevenueForDay(orders, todayBaghdadDayKey()),
        averageOrderValue:
            orders.length > 0
                ? orders.reduce((sum, o) => sum + (Number(o.price) || 0), 0) / orders.length
                : 0,
        conversionRate: orders.length > 0
            ? (orders.filter((o) => o.status === "confirmed" || o.status === "delivered").length /
                orders.length) *
            100
            : 0,
        pendingOrders: orders.filter((o) => o.status === "new").length,
        contactedOrders: orders.filter((o) => o.status === "contacted").length,
        confirmedOrders: orders.filter((o) => o.status === "confirmed").length,
        deliveredOrders: orders.filter((o) => o.status === "delivered").length,
        inTransitOrders: orders.filter((o) => o.status === "in_transit").length,
        rejectedOrders: orders.filter((o) => o.status === "rejected").length,
        completedOrders: orders.filter((o) => o.status === "completed").length,
        noResponseOrders: orders.filter((o) => o.status === "no_response").length,
        returnPendingOrders: orders.filter((o) => o.status === "return_pending").length,
        returnOrders: orders.filter((o) => o.is_return).length,
        urgentOrders: orders.filter((o) => o.priority === "urgent").length,
        revenueTrends,
        velocityMetrics,
        peakTime,
    }), [orders, revenueTrends, velocityMetrics, peakTime]);

    const latestFn = {
        isBlacklisted,
        getBlacklistEntry,
        addToBlacklist,
        removeFromBlacklist,
        getCustomerHistory,
        getCustomerOrderCount,
        getCustomerArchivedCount,
        getDuplicatesForOrder,
        hasDuplicates,
        getCustomerOrders,
    };

    const apiRef = useRef(latestFn);

    useLayoutEffect(() => {
        apiRef.current = latestFn;
    });

    // One wrapper per helper, created once: each forwards to the latest
    // closure in apiRef, so consumers get stable identities that never go stale.
    const [stableAPI] = useState(() => {
        type Api = typeof latestFn;
        type AnyFn = (...args: never[]) => unknown;
        const proxy: Partial<Record<keyof Api, AnyFn>> = {};
        for (const key of Object.keys(latestFn) as Array<keyof Api>) {
            proxy[key] = (...args: never[]) => (apiRef.current[key] as AnyFn)(...args);
        }
        return proxy as Api;
    });

    return {
        // Reference data
        rejectionReasons: auxData.rejectionReasons,
        messageTemplates: auxData.messageTemplates,
        /** The blocked list never arrived: nobody can be marked as blocked, and the screen must say so. */
        blacklistFailed,
        retryBlacklist,

        // Stats
        stats,

        // Stable Functions
        ...stableAPI,
    };
}
