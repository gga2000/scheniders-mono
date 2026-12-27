import type { QueryClient } from "@tanstack/react-query";
import { shopIdentityFromRow } from "@scheniders/shared";
import { dashboardMetricsKey } from "@/lib/analytics/dashboard-metrics-read";
import type { DashboardMetrics } from "@/lib/analytics/dashboard-metrics-schema";
import { homeNeeds } from "@/lib/analytics/home-needs";
import { text } from "@/lib/boot/arabic";
import { photoSet } from "@/lib/boot/first-products";
import { FIRST_PHONE_PRODUCTS, type FirstPhone } from "@/lib/boot/first-text";
import type { BootRequest, BootSession } from "@/lib/boot/schema";
import { billingLockKey, tenantKey, type BillingLock, type TenantRow } from "@/lib/frame-reads";
import { greetingLine } from "@/lib/greeting";
import { addDaysToDayKey, baghdadDayKey } from "@/lib/order-window";
import { ordersAggregatesKey, ordersAggregatesParams, type OrdersAggregates } from "@/lib/orders/aggregates-read";
import { isRunStatus } from "@/lib/orders/order-run";
import { ordersPerDayKey, type OrdersPerDay } from "@/lib/orders/per-day-read";
import { stuckOrderIds } from "@/lib/orders/stuck-in-transit";
import { inTransitKey } from "@/lib/orders/stuck-in-transit-read";
import { isAdminRole, PERMISSIONS } from "@/lib/permissions";
import { productListKey } from "@/lib/products/list-read";
import { phoneShelf, SHELF_FILTERS, SHELF_PHOTO, shelfRow } from "@/lib/products/phone-shelf";
import { canAccessRoute } from "@/lib/route-permissions";
import type { Product } from "@/types/product";

/** The Baghdad days Home's week covers, today last. */
export function phoneWeek(now: number): { from: string; to: string } {
    const to = baghdadDayKey(now);
    return { from: addDaysToDayKey(to, -6), to };
}

/** The shop and the person: Home's title and More's account line. */
function shopText(cache: QueryClient, { tenantId, profile }: BootSession, now: number): FirstPhone {
    const row = cache.getQueryData<TenantRow | null>(tenantKey(tenantId));
    if (!row) return {};
    const { name } = shopIdentityFromRow(row);
    const person = profile?.display_name || profile?.email || "";
    return {
        shop: {
            greeting: greetingLine(text, new Date(now), profile?.display_name, name || null),
            name: name || person,
            person,
            initial: person.charAt(0).toUpperCase(),
            number: row.display_id === null ? "" : `#${row.display_id}`,
        },
    };
}

/** What waits, and today's orders. No sum is sent: money opens hidden. */
function homeText(cache: QueryClient, tenantId: string, now: number): FirstPhone {
    const metrics = cache.getQueryData<DashboardMetrics>(dashboardMetricsKey("all", tenantId));
    const aggregates = cache.getQueryData<OrdersAggregates>(ordersAggregatesKey(ordersAggregatesParams(tenantId, {})));
    if (!metrics || !aggregates) return {};
    const inTransit = cache.getQueryData<[string, string][]>(inTransitKey(tenantId)) ?? [];
    const needs = homeNeeds(aggregates.status_counts, stuckOrderIds(new Map(inTransit), now).length);
    const { ordersToday, ordersYesterday } = metrics.todayStrip;
    const { from, to } = phoneWeek(now);
    const week = cache.getQueryData<OrdersPerDay>(ordersPerDayKey(tenantId, from, to));
    const first: FirstPhone = {
        needs: { look: needs.length > 0 ? "work" : "clear", waiting: String(needs.reduce((sum, need) => sum + need.count, 0)) },
        today: { orders: String(ordersToday), yesterday: ordersYesterday > 0 ? text("phone.home.yesterday", { count: ordersYesterday }) : "" },
        week: { look: week && Object.values(week).some((orders) => orders > 0) ? "orders" : "none" },
    };
    needs.forEach((need, index) => {
        first[`need-${index}`] = {
            count: String(need.count),
            label: text(`phone.home.need.${need.id}`),
            action: text(isRunStatus(need.id) ? "phone.home.start" : "phone.home.open"),
            href: need.href,
        };
    });
    return first;
}

/** The top of the shelf (lib/products/phone-shelf.ts), as it opens: every product, no search. */
function shelfText(cache: QueryClient, { tenantId, role, permissions }: BootSession): FirstPhone {
    const mayEdit = isAdminRole(role) || permissions.includes(PERMISSIONS.EDIT_PRODUCTS);
    const first: FirstPhone = { shelf: { look: mayEdit ? "edit" : "read" } };
    const products = cache.getQueryData<Product[]>(productListKey(tenantId));
    if (!products) return first;
    const { counts, shown, extra } = phoneShelf(products, { query: "", filter: "all" });
    for (const { id } of SHELF_FILTERS) first[`tab-${id}`] = { look: id === "all" ? "on" : "off", count: counts[id] > 0 ? String(counts[id]) : "" };
    // With extra products alone there is a row that opens them, which only the page draws.
    if (shown.length > 0 || extra.length === 0) first.list = { look: shown.length > 0 ? "rows" : "none" };
    shown.slice(0, FIRST_PHONE_PRODUCTS).forEach((product, index) => {
        first[`product-${index}`] = {
            look: product.is_visible ? "" : "hidden",
            href: `/products/${product.id}/edit`,
            photo: photoSet(product, SHELF_PHOTO),
            name: product.name,
            ...shelfRow(product, text, "ar"),
        };
    });
    return first;
}

/**
 * The first text of a phone page (lib/boot/first-text.ts), from the reads made
 * for it. Nothing for a shop that is locked for billing or a page closed to
 * this role: another screen stands there.
 */
export function firstOfPhone(cache: QueryClient, request: BootRequest, session: BootSession, now: number): FirstPhone {
    const { path } = request;
    const { tenantId, role, permissions } = session;
    if (!tenantId || !role || !canAccessRoute(path, role, permissions)) return {};
    if (cache.getQueryData<BillingLock>(billingLockKey(tenantId))?.locked !== false) return {};
    if (path === "/dashboard") return { ...shopText(cache, session, now), ...homeText(cache, tenantId, now) };
    if (path === "/more") return shopText(cache, session, now);
    if (path === "/products") return shelfText(cache, session);
    return {};
}
