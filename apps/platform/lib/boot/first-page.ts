import type { InfiniteData, QueryClient } from "@tanstack/react-query";
import { governorateLabel } from "@scheniders/shared";
import { dashboardMetricsKey } from "@/lib/analytics/dashboard-metrics-read";
import type { DashboardMetrics } from "@/lib/analytics/dashboard-metrics-schema";
import { storeOverviewKey, storeOverviewMetrics, type OverviewMetricKey, type StoreOverviewRaw } from "@/lib/analytics/store-overview";
import { formatPhoneDisplay, spentLabel } from "@/lib/customer-format";
import { firstDeliveryPending } from "@/lib/customer-reliability";
import { CUSTOMERS_PAGE_LIMIT, OPENING_CUSTOMER_FILTERS, customersListKey, type CustomersListPage, type PaginatedCustomer } from "@/lib/customers/list-read";
import { billingLockKey, type BillingLock } from "@/lib/frame-reads";
import { FIRST_DAYS_ORDERS, realOrders } from "@/lib/first-days";
import { ar } from "@/lib/i18n-ar";
import { addressParts } from "@/lib/orders/address-area";
import { canAccessRoute } from "@/lib/route-permissions";
import { interpolate, lookup } from "@/lib/translate";
import { FINANCIAL_MASK } from "@/lib/utils";
import { bootDashboardRange, type BootRequest, type BootSession } from "@/lib/boot/schema";

/** One customer as ready text (components/customers/customers-loading.tsx). */
export interface FirstCustomer {
    name: string;
    phone: string;
    orders: string;
    place: string;
    spent: string;
}

/** One of Home's figures as ready text (components/dashboard/home-loading.tsx). */
export interface FirstFigure {
    label: string;
    value: string;
}

/** The outlines on the loading Customers page. */
export const FIRST_CUSTOMERS = 5;

/** The figures in the loading Home page's outlines: the real row's first four. */
const FIRST_FIGURES = ["visitors", "orders", "sales", "conversion"] as const satisfies readonly OverviewMetricKey[];

/** Only the Arabic page is drawn early (lib/boot/script.ts). */
function text(key: keyof typeof ar, vars?: Record<string, string | number>): string {
    return interpolate(lookup(ar, "ar", key, vars) ?? "", vars);
}

function customerText(customer: PaginatedCustomer): FirstCustomer {
    const governorate = customer.governorate ? governorateLabel(customer.governorate, "ar") || customer.governorate : "";
    const area = addressParts(customer.address_details?.trim() ?? "", customer.city).area || customer.city || "";
    return {
        name: customer.name,
        phone: customer.has_name ? formatPhoneDisplay(customer.phone) : "",
        orders: text("customers.card.orderCount", { count: customer.total_orders }),
        place: [governorate, area].filter(Boolean).join(" · "),
        spent: spentLabel(customer.total_spent, firstDeliveryPending(customer)),
    };
}

/** Home's figures. Money opens hidden behind the eye, so its value is the mask and the sum is never sent. */
function figuresText(raw: StoreOverviewRaw, range: "today" | "7d"): FirstFigure[] {
    const period = text(`dashboard.pipeline.period.${range}`);
    const values = new Map(storeOverviewMetrics(raw, range).map((metric) => [metric.key, metric.value]));
    return FIRST_FIGURES.map((key) => {
        const value = values.get(key) ?? 0;
        return {
            label: `${text(`dashboard.overview.${key}`)} · ${period}`,
            value: key === "sales" ? FINANCIAL_MASK : key === "conversion" ? `${value.toFixed(2)}%` : Math.round(value).toLocaleString("en-US"),
        };
    });
}

/**
 * The top of the page a request opens, as text, from the reads already made
 * for it (lib/boot/read.ts). Empty when the page will show something else: a
 * role it is closed to, a billing-locked shop, a new shop's own Home, or a
 * period the shop's plan may not open on.
 */
export function firstOfPage(cache: QueryClient, request: BootRequest, session: BootSession): FirstCustomer[] | FirstFigure[] {
    const { tenantId } = session;
    if (!session.role || !canAccessRoute(request.path, session.role, session.permissions)) return [];
    if (cache.getQueryData<BillingLock>(billingLockKey(tenantId))?.locked !== false) return [];
    if (request.path === "/customers") {
        const list = cache.getQueryData<InfiniteData<CustomersListPage>>(customersListKey(tenantId, CUSTOMERS_PAGE_LIMIT, OPENING_CUSTOMER_FILTERS));
        return (list?.pages[0]?.customers ?? []).slice(0, FIRST_CUSTOMERS).map(customerText);
    }
    if (request.path === "/dashboard") {
        // An owner with hardly any orders may get the first-days Home, which has no such figures.
        const allTime = cache.getQueryData<DashboardMetrics>(dashboardMetricsKey("all", tenantId));
        if (!allTime || (session.role === "admin" && realOrders(allTime) < FIRST_DAYS_ORDERS)) return [];
        const range = bootDashboardRange(request);
        const overview = cache.getQueryData<StoreOverviewRaw>(storeOverviewKey(tenantId));
        // 30 days and "all" are the Team plan's: on Start the page opens on 7 days instead.
        return overview && (range === "today" || range === "7d") ? figuresText(overview, range) : [];
    }
    return [];
}
