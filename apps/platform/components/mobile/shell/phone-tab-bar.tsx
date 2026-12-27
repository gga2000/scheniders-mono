"use client";

import { Home, LayoutGrid, Package, Plus, ShoppingBag } from "lucide-react";
import { useRouter } from "next/navigation";
import type { ComponentType } from "react";
import { QuietLink } from "@/components/layout/quiet-link";
import { useAppPath } from "@/hooks/use-app-path";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useMayOpen } from "@/hooks/use-may-open";
import { useOrdersAggregates } from "@/hooks/use-orders-aggregates";
import { PHONE_LOOK } from "./phone-look";
import { PHONE_TABS, phoneTabFor, type PhoneTab } from "@/lib/phone-app";
import { cn } from "@/lib/utils";
import { useOrderStore } from "@/store/use-order-store";

const ICONS: Record<PhoneTab, ComponentType<{ className?: string; strokeWidth?: number }>> = {
    home: Home,
    orders: Package,
    products: ShoppingBag,
    more: LayoutGrid,
};

/** The count the Orders chip «جديد» shows, so the bar and the page always agree. */
function useNewOrdersCount(enabled: boolean): number {
    const aggregates = useOrdersAggregates({}, { enabled });
    const counts: unknown = aggregates.data?.status_counts;
    if (typeof counts !== "object" || counts === null || !("new" in counts)) return 0;
    return typeof counts.new === "number" ? counts.new : 0;
}

/**
 * The phone app's bottom bar: Home, Orders, New order, Products, More. Rendered
 * by DashboardLayout under 768 px only, so the computer view never sees it.
 */
export function PhoneTabBar() {
    const pathname = useAppPath();
    const router = useRouter();
    const { t } = useLanguage();
    // Home sits where reading starts: on the right in Arabic.
    const dir = useTextDir();
    const mayOpen = useMayOpen();
    const mayOrders = mayOpen("/orders");
    const newOrders = useNewOrdersCount(mayOrders);
    const active = phoneTabFor(pathname);
    const tabs = PHONE_TABS.filter((tab) => mayOpen(tab.href));
    const before = tabs.slice(0, Math.ceil(tabs.length / 2));
    const after = tabs.slice(before.length);

    // The New order window belongs to the orders pages (OrdersCreateDialog),
    // which read this flag when they mount.
    const newOrder = () => {
        useOrderStore.getState().setIsCreateModalOpen(true);
        if (pathname !== "/orders") router.push("/orders");
    };

    const link = ({ tab, href, labelKey }: (typeof PHONE_TABS)[number]) => {
        const Icon = ICONS[tab];
        const on = tab === active;
        const badge = tab === "orders" ? newOrders : 0;
        return (
            <QuietLink
                key={tab}
                href={href}
                // The setup guide walks to a page through these (lib/merchant-guide/route.ts);
                // More stands where the menu button was.
                data-guide={tab === "more" ? "nav-menu" : `nav-${href.slice(1)}`}
                aria-current={on ? "page" : undefined}
                aria-label={badge > 0 ? `${t(labelKey)}, ${t("phone.tab.newCount", { count: badge })}` : undefined}
                className={cn(
                    "relative flex min-h-[56px] flex-1 flex-col items-center justify-center gap-0.5 text-xs font-medium text-white/60 active:scale-95",
                    on && "font-bold text-white",
                )}
            >
                <span className={cn("relative grid h-8 w-14 place-items-center rounded-full", on && "bg-white/14")}>
                    <Icon className="h-[22px] w-[22px]" strokeWidth={on ? 2.3 : 1.9} />
                    {badge > 0 && (
                        <span className="absolute -top-1 right-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[#E5243B] px-1 text-[10px] font-bold leading-none text-white tabular-nums ring-2 ring-[#1d1715]">
                            {badge > 99 ? "99+" : badge}
                        </span>
                    )}
                </span>
                {t(labelKey)}
            </QuietLink>
        );
    };

    return (
        <nav
            aria-label={t("phone.tab.bar")}
            dir={dir}
            data-testid="phone-tab-bar"
            className="pointer-events-none fixed inset-x-0 bottom-0 z-[42] flex items-end pb-[max(0.5rem,var(--safe-area-bottom))] pl-[max(0.75rem,var(--safe-area-left))] pr-[max(0.75rem,var(--safe-area-right))]"
            style={{ height: "calc(var(--mobile-nav-height) + var(--safe-area-bottom))" }}
        >
            {/* What scrolls under the bar fades into the page, so no cut-off line of it shows below. */}
            <span aria-hidden="true" className="absolute inset-x-0 bottom-0 -z-10 h-full bg-linear-to-t from-(--background) from-30% to-transparent" />
            {/* A floating ink bar: the page shows round its upper corners. */}
            <div
                className="pointer-events-auto flex h-16 w-full items-stretch rounded-[26px] px-1 shadow-[0_10px_30px_-10px_rgba(0,0,0,0.55)] ring-1 ring-white/10"
                style={{ background: PHONE_LOOK.ink }}
            >
                {before.map(link)}
                {mayOrders && (
                    <div className="flex w-[72px] shrink-0 items-center justify-center">
                        <button
                            type="button"
                            onClick={newOrder}
                            aria-label={t("phone.tab.newOrder")}
                            data-testid="phone-new-order"
                            className="grid h-[52px] w-[52px] place-items-center rounded-[20px] bg-[#d91f36] text-white active:scale-95"
                        >
                            <Plus className="h-7 w-7" strokeWidth={2.6} />
                        </button>
                    </div>
                )}
                {after.map(link)}
            </div>
        </nav>
    );
}
