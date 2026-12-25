"use client";

import { shopIdentityFromRow } from "@scheniders/shared";
import { balooArabic } from "@/app/fonts/baloo";
import { WidgetBoundary } from "@/components/dashboard/widget-boundary";
import { RecentOrdersFeed } from "@/components/dashboard/widgets/recent-orders-feed";
import { GoalSlot } from "@/components/goals/goal-slot";
import { useStorefrontUrlState } from "@/hooks/use-storefront-url";
import type { RecentOrderDisplayRow } from "@/lib/analytics/dashboard-metrics-schema";
import { NO_ORDER_DAY, shopDay } from "@/lib/first-days";
import type { TenantRow } from "@/lib/frame-reads";
import { cn } from "@/lib/utils";
import { FirstCustomer } from "./first-customer";
import { MyShop } from "./my-shop";
import { PracticeBox } from "./practice-box";
import { TodayStep } from "./today-step";

/** The two big tiles fill the first screen under the greeting, and no more than that on a tall one. */
const TILE_H = "xl:h-[clamp(560px,calc(100dvh-220px),740px)]";

/** What Home shows under its greeting until the shop has had a few real orders (lib/first-days.ts). */
export function FirstDaysHome({
    tenant,
    orders,
    recentOrders,
    updatedAt,
    now,
    onOrder,
}: {
    tenant: TenantRow;
    /** Real orders so far. */
    orders: number;
    recentOrders: RecentOrderDisplayRow[];
    updatedAt: number;
    now: number;
    onOrder: (order: RecentOrderDisplayRow) => void;
}) {
    const { url: address, resolved } = useStorefrontUrlState(tenant.slug, tenant.id);
    const url = resolved ? address : null;
    const name = shopIdentityFromRow(tenant).name;

    return (
        <div data-testid="first-days-home" className={balooArabic.variable}>
            <div className="grid gap-6">
                {/* On top as on the usual Home: the band celebrates a reached goal only where it is seen. */}
                <WidgetBoundary label="goal"><GoalSlot ask={orders > 0} /></WidgetBoundary>
                <div className="grid gap-6 xl:grid-cols-12">
                    <TodayStep className={cn("min-h-[340px] xl:col-span-7", TILE_H)} />
                    <MyShop name={name} url={url} className={cn("h-[560px] xl:col-span-5", TILE_H)} />
                </div>
                {orders > 0 && (
                    <WidgetBoundary label="recent-orders-feed">
                        <RecentOrdersFeed orders={recentOrders} updatedAt={updatedAt} onOrderClick={onOrder} />
                    </WidgetBoundary>
                )}
                {orders === 0 && shopDay(tenant.created_at, now) >= NO_ORDER_DAY && (
                    <WidgetBoundary label="first-customer">
                        <FirstCustomer tenantId={tenant.id} shopName={name} url={url} />
                    </WidgetBoundary>
                )}
                <WidgetBoundary label="practice-orders">
                    <PracticeBox tenantId={tenant.id} />
                </WidgetBoundary>
            </div>
        </div>
    );
}
