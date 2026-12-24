"use client";

import { Home, LayoutGrid, Package, Plus, ShoppingBag } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import type { ComponentType } from "react";
import { QuietLink } from "@/components/layout/quiet-link";
import { useAuth } from "@/hooks/use-auth";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useOrdersAggregates } from "@/hooks/use-orders-aggregates";
import { PHONE_TABS, phoneTabFor, type PhoneTab } from "@/lib/phone-app";
import { canAccessRoute } from "@/lib/route-permissions";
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
    const pathname = usePathname() ?? "";
    const router = useRouter();
    const { t } = useLanguage();
    // Home sits where reading starts: on the right in Arabic.
    const dir = useTextDir();
    const { role, permissions } = useAuth();
    const mayOrders = canAccessRoute("/orders", role, permissions);
    const newOrders = useNewOrdersCount(mayOrders);
    const active = phoneTabFor(pathname);
    const tabs = PHONE_TABS.filter((tab) => canAccessRoute(tab.href, role, permissions));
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
                    "relative flex min-h-[56px] flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium text-[var(--foreground-muted)] active:scale-95",
                    on && "font-bold text-foreground",
                )}
            >
                <span className={cn("relative grid h-8 w-14 place-items-center rounded-full", on && "bg-[var(--nav-accent)] text-[var(--nav-accent-fg)]")}>
                    <Icon className="h-[22px] w-[22px]" strokeWidth={on ? 2.3 : 1.9} />
                    {badge > 0 && (
                        <span className="absolute -top-1 right-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-[#E5243B] px-1 text-[10px] font-bold leading-none text-white tabular-nums ring-2 ring-[var(--card-bg)]">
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
            className="fixed inset-x-0 bottom-0 z-[42] flex items-stretch border-t border-[var(--card-border)] bg-[var(--card-bg)] px-1 pb-[var(--safe-area-bottom)] pl-[max(0.25rem,var(--safe-area-left))] pr-[max(0.25rem,var(--safe-area-right))]"
            style={{ height: "calc(var(--mobile-nav-height) + var(--safe-area-bottom))" }}
        >
            {before.map(link)}
            {mayOrders && (
                <div className="flex w-[72px] shrink-0 items-start justify-center">
                    <button
                        type="button"
                        onClick={newOrder}
                        aria-label={t("phone.tab.newOrder")}
                        data-testid="phone-new-order"
                        className="-mt-5 grid h-14 w-14 place-items-center rounded-full bg-[var(--nav-accent)] text-[var(--nav-accent-fg)] shadow-[0_8px_20px_-6px_rgba(0,0,0,0.45)] ring-4 ring-[var(--background)] active:scale-95"
                    >
                        <Plus className="h-7 w-7" strokeWidth={2.4} />
                    </button>
                </div>
            )}
            {after.map(link)}
        </nav>
    );
}
