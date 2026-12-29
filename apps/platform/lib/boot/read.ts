import { dehydrate, QueryClient } from "@tanstack/react-query";
import type { SupabaseClient } from "@supabase/supabase-js";
import { dashboardMetricsKey, readDashboardMetrics } from "@/lib/analytics/dashboard-metrics-read";
import {
    CUSTOMERS_PAGE_LIMIT, OPENING_CUSTOMER_FILTERS, customersListKey, customerStatsKey, readCustomersPage, readCustomerStats,
} from "@/lib/customers/list-read";
import { readStoreOverview, storeOverviewKey } from "@/lib/analytics/store-overview";
import { ordersAggregatesKey, ordersAggregatesParams, readOrdersAggregates } from "@/lib/orders/aggregates-read";
import { ordersPerDayKey, readOrdersPerDay } from "@/lib/orders/per-day-read";
import { inTransitKey, readInTransitPairs } from "@/lib/orders/stuck-in-transit-read";
import { financeSummaryKey, readFinanceSummary } from "@/lib/finance/summary-read";
import { readCashOnTheRoad, type CashOnTheRoad } from "@/lib/finance/cash-on-the-road";
import { openingSummaryDays, parseStoredPeriod } from "@/lib/finance/period";
import { monthGoalKey, readMonthGoal } from "@/lib/goals/month-goal";
import {
    categoryListKey, productListKey, productSalesKey, readCategories, readProductSales, readProductsForFirstLoad,
} from "@/lib/products/list-read";
import { readShopDay, shopDayKey } from "@/lib/goals/shop-day";
import { readShopRoad, shopRoadKey } from "@/lib/goals/shop-road";
import { readProfileRow, readTenantAccess } from "@/lib/session-context";
import { firstOfPage } from "@/lib/boot/first-page";
import { firstOfPhone, phoneWeek } from "@/lib/boot/first-phone";
import { readFrame } from "@/lib/boot/frame";
import { BootSessionSchema, bootDashboardRange, type BootPayload, type BootRequest, type BootSession } from "@/lib/boot/schema";

/** Who the verified token says is signed in. */
export interface BootUser {
    userId: string;
    /** The token's app_metadata.support_viewer (set only by the staff console). */
    supportViewer: boolean;
}

/** What the server answers: the first load, and the page's top as text for its loading outlines, which the head script alone reads. */
export type BootAnswer = BootPayload & { first: ReturnType<typeof firstOfPage> | ReturnType<typeof firstOfPhone> };

/**
 * The reads a page opens with, under the keys its hooks use, for `tenantId`:
 * the frame's on every page (lib/boot/frame.ts), then the page's own. Each is the hook's own read function. A read that fails is left out (`dehydrate`
 * keeps successful reads only): the page then asks for it itself and shows its
 * failure the usual way.
 */
async function readPageQueries(client: SupabaseClient, userId: string, tenantId: string, request: BootRequest, now: number): Promise<QueryClient> {
    const queryClient = new QueryClient();
    const reads: Promise<void>[] = [readFrame(queryClient, client, userId, tenantId)];
    if (request.path === "/dashboard" && request.phone) {
        const params = ordersAggregatesParams(tenantId, {});
        const { from, to } = phoneWeek(now);
        reads.push(
            queryClient.prefetchQuery({ queryKey: dashboardMetricsKey("all", tenantId), queryFn: () => readDashboardMetrics(client, "all", tenantId) }),
            queryClient.prefetchQuery({ queryKey: ordersAggregatesKey(params), queryFn: () => readOrdersAggregates(client, params) }),
            queryClient.prefetchQuery({ queryKey: inTransitKey(tenantId), queryFn: () => readInTransitPairs(client, tenantId) }),
            queryClient.prefetchQuery({ queryKey: ordersPerDayKey(tenantId, from, to), queryFn: () => readOrdersPerDay(client, tenantId, from, to) }),
        );
    } else if (request.path === "/dashboard") {
        const range = bootDashboardRange(request);
        reads.push(queryClient.prefetchQuery({
            queryKey: dashboardMetricsKey("all", tenantId),
            queryFn: () => readDashboardMetrics(client, "all", tenantId),
        }));
        if (range !== "all") {
            reads.push(queryClient.prefetchQuery({
                queryKey: dashboardMetricsKey(range, tenantId),
                queryFn: () => readDashboardMetrics(client, range, tenantId),
            }));
        }
        const params = ordersAggregatesParams(tenantId, {});
        reads.push(queryClient.prefetchQuery({
            queryKey: ordersAggregatesKey(params),
            queryFn: () => readOrdersAggregates(client, params),
        }));
        reads.push(queryClient.prefetchQuery({
            queryKey: storeOverviewKey(tenantId),
            queryFn: () => readStoreOverview(client, tenantId),
        }));
        // The goal sits above the figures: read later, it pushes them down.
        reads.push(queryClient.prefetchQuery({
            queryKey: shopDayKey(tenantId),
            queryFn: () => readShopDay(client, tenantId),
        }));
        reads.push(queryClient.prefetchQuery({
            queryKey: monthGoalKey(tenantId),
            queryFn: () => readMonthGoal(client, tenantId),
        }));
        // What the shop has become stands beside the greeting.
        reads.push(queryClient.prefetchQuery({
            queryKey: shopRoadKey(tenantId),
            queryFn: () => readShopRoad(client, tenantId),
        }));
    } else if (request.path === "/finances") {
        const { current, compare } = openingSummaryDays(parseStoredPeriod(request.financePeriod), "last30");
        // The road is "now", the same for both periods: read it once for the two.
        let road: Promise<CashOnTheRoad> | null = null;
        const roadNow = () => (road ??= readCashOnTheRoad(client, tenantId));
        reads.push(queryClient.prefetchQuery({
            queryKey: financeSummaryKey(tenantId, current),
            queryFn: () => readFinanceSummary(client, tenantId, current, roadNow()),
        }));
        if (compare) {
            reads.push(queryClient.prefetchQuery({
                queryKey: financeSummaryKey(tenantId, compare),
                queryFn: () => readFinanceSummary(client, tenantId, compare, roadNow()),
            }));
        }
    } else if (request.path === "/customers" && !request.linked) {
        reads.push(
            queryClient.prefetchInfiniteQuery({
                queryKey: customersListKey(tenantId, CUSTOMERS_PAGE_LIMIT, OPENING_CUSTOMER_FILTERS),
                initialPageParam: 1,
                queryFn: ({ pageParam }) => readCustomersPage(client, CUSTOMERS_PAGE_LIMIT, OPENING_CUSTOMER_FILTERS, pageParam),
            }),
            queryClient.prefetchQuery({ queryKey: customerStatsKey(tenantId), queryFn: () => readCustomerStats(client) }),
        );
    } else if (request.path === "/products" && request.phone && !request.linked) {
        reads.push(queryClient.prefetchQuery({ queryKey: productListKey(tenantId), queryFn: () => readProductsForFirstLoad(client, tenantId) }));
    } else if (request.path === "/products" && !request.linked) {
        reads.push(
            queryClient.prefetchQuery({ queryKey: productListKey(tenantId), queryFn: () => readProductsForFirstLoad(client, tenantId) }),
            // Sales decide the order the page opens on.
            queryClient.prefetchQuery({ queryKey: productSalesKey(tenantId), queryFn: () => readProductSales(client, tenantId) }),
            queryClient.prefetchQuery({ queryKey: categoryListKey({}, tenantId), queryFn: () => readCategories(client, tenantId) }),
        );
    }
    await Promise.all(reads);
    return queryClient;
}

/**
 * Who the signed-in user is in their current shop, and the page's first
 * figures, read as that user. The shop is the one their profile has open
 * (user_profiles.current_tenant_id), never one the request names, and every
 * read runs under RLS exactly as the browser's would.
 *
 * Throws when the user's own rows cannot be read: the browser then reads them
 * itself, as it always did.
 */
export async function readBoot(client: SupabaseClient, user: BootUser, request: BootRequest, now: () => number): Promise<BootAnswer> {
    const { userId } = user;
    const profileRead = await readProfileRow(client, userId);
    if (profileRead.kind === "failed") throw new Error(`profile read failed: ${profileRead.message}`);

    if (profileRead.kind === "none") {
        const session: BootSession = { userId, profile: null, tenantId: null, role: null, permissions: [], supportView: null };
        return { v: 1, serverNow: now(), session, queries: null, first: [] };
    }

    // Checked here as the browser will check it, so a row it would refuse is never sent.
    const profile = BootSessionSchema.shape.profile.unwrap().parse(profileRead.profile);
    const tenantId = profile.current_tenant_id ?? null;
    const [access, cache] = await Promise.all([
        readTenantAccess(client, {
            userId,
            tenantId,
            platformRole: profile.role,
            isSupportViewer: async () => user.supportViewer,
        }),
        tenantId ? readPageQueries(client, userId, tenantId, request, now()) : Promise.resolve(null),
    ]);
    const session: BootSession = { userId, profile, tenantId, ...access };
    return {
        v: 1,
        serverNow: now(),
        session,
        queries: cache && dehydrate(cache),
        first: !cache ? [] : request.phone ? firstOfPhone(cache, request, session, now()) : firstOfPage(cache, request, session),
    };
}
