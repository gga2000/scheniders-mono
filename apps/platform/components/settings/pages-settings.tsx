"use client";

import { Check, Minus } from "lucide-react";
import { SummaryCard } from "@/components/finances/summary/summary-card";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useSellsWholesale } from "@/hooks/use-tenant";
import { ROUTE_PERMISSIONS } from "@/lib/route-permissions";
import { TENANT_ROLES } from "@/lib/permissions";
import { cn } from "@/lib/utils";

/** Page name shown for each gated route in lib/route-permissions. */
export const ROUTE_LABEL_KEYS: Readonly<Record<string, string>> = {
    "/orders": "nav.orders",
    "/customers": "nav.customers",
    "/customers/win-back": "nav.winBack",
    "/bookings": "nav.bookings",
    "/products": "nav.products",
    "/offers": "nav.offers",
    "/printing": "nav.printing",
    "/prime": "nav.prime",
    "/returns": "nav.returns",
    "/returns/scan": "settings.pages.route.returnsScan",
    "/shipping-export": "settings.pages.route.shippingExport",
    "/till/shops": "nav.tillShops",
    "/till": "nav.till",
    "/finances": "nav.finances",
    "/ads": "nav.ads",
    "/salaries": "nav.financesSalaries",
    "/reports": "nav.reports",
    "/wholesale": "nav.groupWholesale",
    "/team": "nav.team",
    "/settings": "nav.settings",
    "/admin/data-import": "settings.pages.route.dataImport",
};

/**
 * Read-only view of who can open which page. It is drawn from the same
 * ROUTE_PERMISSIONS the sidebar and route guard use, so it cannot drift.
 */
export function PageSettings() {
    const { t } = useLanguage();
    const dir = useTextDir();
    const wholesale = useSellsWholesale();
    const routes = Object.keys(ROUTE_LABEL_KEYS).filter((route) => route !== "/wholesale" || wholesale);

    return (
        <SummaryCard title={t("settings.pages.title")} sub={t("settings.pages.subtitle")} textDir={dir} testId="page-access">
            <table className="w-full text-sm">
                <thead>
                    <tr className="text-[12.5px] text-muted">
                        <th className="pb-2 text-left font-medium">{t("settings.pages.col.page")}</th>
                        {TENANT_ROLES.map((role) => (
                            <th key={role} className="w-28 pb-2 text-center font-medium max-lg:w-20">{t(`team.role.${role}`)}</th>
                        ))}
                    </tr>
                </thead>
                <tbody className="divide-y divide-[var(--card-border)]">
                    {routes.map((route) => {
                        const rule = ROUTE_PERMISSIONS[route];
                        return (
                            <tr key={route} data-testid={`page-row-${route}`}>
                                <td className="py-2.5 pe-4">
                                    <p className="text-[13.5px] font-medium text-foreground"><bdi>{t(ROUTE_LABEL_KEYS[route])}</bdi></p>
                                    {rule.permission && (
                                        <p className="mt-0.5 text-[12px] text-muted">
                                            <bdi>{t("settings.pages.orPermission", { permission: t(`team.perm.${rule.permission}`) })}</bdi>
                                        </p>
                                    )}
                                </td>
                                {TENANT_ROLES.map((role) => {
                                    const open = rule.roles.includes(role);
                                    const label = t(open ? "settings.pages.open" : "settings.pages.closed");
                                    const Mark = open ? Check : Minus;
                                    return (
                                        <td key={role} className="py-2.5 text-center" title={label}>
                                            <Mark
                                                className={cn("mx-auto size-4", open ? "text-emerald-600 dark:text-emerald-400" : "text-stone-400 dark:text-stone-500")}
                                                aria-hidden="true"
                                            />
                                            <span className="sr-only">{label}</span>
                                        </td>
                                    );
                                })}
                            </tr>
                        );
                    })}
                </tbody>
            </table>
            <div className="mt-4 space-y-1 border-t border-[var(--card-border)] pt-4 text-left text-[12.5px] leading-relaxed text-muted">
                <p><bdi>{t("settings.pages.noteOthers")}</bdi></p>
                <p><bdi>{t("settings.pages.noteChange")}</bdi></p>
            </div>
        </SummaryCard>
    );
}
