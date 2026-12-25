import type { InfiniteData, QueryClient } from "@tanstack/react-query";
import { governorateLabel } from "@scheniders/shared";
import { dashboardMetricsKey } from "@/lib/analytics/dashboard-metrics-read";
import type { DashboardMetrics } from "@/lib/analytics/dashboard-metrics-schema";
import { storeOverviewKey, storeOverviewMetrics, OVERVIEW_FORMAT, OVERVIEW_MONEY, type StoreOverviewRaw } from "@/lib/analytics/store-overview";
import { formatPhoneDisplay, spentLabel } from "@/lib/customer-format";
import { firstDeliveryPending } from "@/lib/customer-reliability";
import { CUSTOMERS_PAGE_LIMIT, OPENING_CUSTOMER_FILTERS, customersListKey, type CustomersListPage, type PaginatedCustomer } from "@/lib/customers/list-read";
import { billingLockKey, type BillingLock } from "@/lib/frame-reads";
import { FIRST_DAYS_ORDERS, realOrders } from "@/lib/first-days";
import { goalTop, type GoalSpan, type GoalTop } from "@/lib/goals/goal-top";
import { monthGoalKey, type MonthGoal } from "@/lib/goals/month-goal";
import { GOAL_PICK_ORDER, daysSince, goalPicks, shopDayKey, type ShopDay } from "@/lib/goals/shop-day";
import { ar } from "@/lib/i18n-ar";
import { addressParts } from "@/lib/orders/address-area";
import { isAdminRole } from "@/lib/permissions";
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

type GoalLook = GoalTop["look"];

/**
 * Home's goal box as ready text (components/dashboard/home-loading.tsx): the
 * words of today's goal, and which look the page will open on. That is up to
 * the device too: the head script takes it by the goal picked there ("" for
 * none), then by whether today's question was closed there.
 */
export interface FirstGoal {
    looks: Record<GoalSpan | "", [asked: GoalLook, closed: GoalLook]>;
    title: string;
    note: string;
    /** The ring's number and its goal. */
    count?: string;
    of?: string;
    [pick: `pick${number}` | `name${number}`]: string;
}

/** One of Home's figures as ready text (components/dashboard/home-loading.tsx). */
export interface FirstFigure {
    label: string;
    period: string;
    value: string;
}

/** Home from the top: the goal box, then the six figures. */
export type FirstHome = [FirstGoal, ...FirstFigure[]];

/** The outlines on the loading Customers page. */
export const FIRST_CUSTOMERS = 5;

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
    return storeOverviewMetrics(raw, range).map(({ key, value }) => ({
        label: text(`dashboard.overview.${key}`),
        period: text(`dashboard.pipeline.period.${range}`),
        value: OVERVIEW_MONEY.has(key) ? FINANCIAL_MASK : OVERVIEW_FORMAT[key](value),
    }));
}

/** The goal box's words, as its looks say them (components/goals). An unread day has no box; the month's words come with the page. */
function goalText(day: ShopDay | undefined, month: MonthGoal | null | undefined, mayChange: boolean): FirstGoal {
    const look = (picked: GoalSpan | null, asks: boolean): GoalLook => (day ? goalTop(day, month, { mayChange, asks, picked }).look : "none");
    const on = (picked: GoalSpan | null): [GoalLook, GoalLook] => [look(picked, true), look(picked, false)];
    const looks = { "": on(null), day: on("day"), month: on("month") };
    if (!day) return { looks, title: "", note: "" };
    if (looks[""][0] === "rest") return { looks, title: text("goals.rest.title"), note: `${text("goals.rest.body")} ${text("goals.rest.last", { count: daysSince(day) })}` };
    if (day.goal !== null) {
        const reached = day.orders >= day.goal;
        return {
            looks,
            title: reached ? text("goals.reached") : text("goals.left", { count: day.goal - day.orders }),
            note: reached ? text("goals.over", { count: day.orders - day.goal }) : text("goals.yesterday", { count: day.before[day.before.length - 1] }),
            count: String(day.orders),
            of: text("goals.of", { goal: day.goal }),
        };
    }
    const { picks, own } = goalPicks(day.before);
    const goal: FirstGoal = { looks, title: text("goals.ask"), note: text(own ? "goals.ask.own" : "goals.ask.first") };
    GOAL_PICK_ORDER.forEach((id, i) => {
        goal[`pick${i}`] = String(picks[id]);
        goal[`name${i}`] = text(own ? `goals.pick.${id}` : `goals.pick.first.${id}`);
    });
    return goal;
}

/**
 * The top of the page a request opens, as text, from the reads already made
 * for it (lib/boot/read.ts). Empty when the page will show something else: a
 * role it is closed to, a billing-locked shop, a new shop's own Home, or a
 * period the shop's plan may not open on.
 */
export function firstOfPage(cache: QueryClient, request: BootRequest, session: BootSession): FirstCustomer[] | FirstHome | [] {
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
        if (!overview || (range !== "today" && range !== "7d")) return [];
        const goal = goalText(cache.getQueryData<ShopDay>(shopDayKey(tenantId)), cache.getQueryData<MonthGoal | null>(monthGoalKey(tenantId)), isAdminRole(session.role));
        return [goal, ...figuresText(overview, range)];
    }
    return [];
}
