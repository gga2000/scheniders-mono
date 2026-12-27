"use client";

import { useQueryClient } from "@tanstack/react-query";
import { CloudAlert, SearchX, SlidersHorizontal, Users, WifiOff } from "lucide-react";
import { useCallback, useMemo } from "react";
import { balooArabic } from "@/app/fonts/baloo";
import { QuietLink } from "@/components/layout/quiet-link";
import { PhoneEmpty } from "@/components/mobile/shell/phone-empty";
import { PhonePills } from "@/components/mobile/shell/phone-pills";
import { PhonePullRefresh } from "@/components/mobile/shell/phone-pull-refresh";
import { PhoneSearchField } from "@/components/mobile/shell/phone-search-field";
import { useCustomerFilters } from "@/hooks/use-customer-filters";
import { useCustomerUrlState } from "@/hooks/use-customer-url-state";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useLoadFailureHint } from "@/hooks/use-load-failure-hint";
import { parseCustomerSort, useCustomerDashboardStats, usePaginatedCustomers } from "@/hooks/use-paginated-customers";
import { FULL_CUSTOMERS_HREF } from "@/lib/customers/full-page";
import { CUSTOMERS_PAGE_LIMIT } from "@/lib/customers/list-read";
import { activeSegment, INSIGHT_SEGMENTS, SEGMENTS, segmentLabel, type SegDef } from "@/lib/customers/segments";
import { cn } from "@/lib/utils";
import { CustomersList } from "./customers-list";
import { CustomerRowsOutline } from "./customers-outline";

/**
 * The phone's customers: who they are, how often they order, and who to be
 * careful with; a tap opens one. Exports, campaigns, tags in bulk and the
 * table stay on the computer's page, one tap away.
 */
export function PhoneCustomersPage() {
    const { t } = useLanguage();
    const dir = useTextDir();
    const queryClient = useQueryClient();
    const failureHint = useLoadFailureHint();
    const { state, chips, setChips, rawSearch, setSearch } = useCustomerUrlState();
    const { insights, valueFilter, riskFilter, laneFilter, filters, filtered } = useCustomerFilters(state, chips);
    const { data, error, isPending, refetch, hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = usePaginatedCustomers(CUSTOMERS_PAGE_LIMIT, filters);
    const { data: stats } = useCustomerDashboardStats();
    const customers = useMemo(() => data?.pages.flatMap((page) => page.customers) ?? [], [data]);
    const active = activeSegment({ value: valueFilter, risk: riskFilter, lane: laneFilter });
    const more = useCallback(() => void fetchNextPage(), [fetchNextPage]);

    const pick = ({ state: view }: SegDef) => {
        const by = parseCustomerSort(view.sort?.by);
        // The quiet VIPs come longest away first; every other view goes back to most orders first.
        setChips(view, by && view.sort ? { by, order: view.sort.order } : { by: "total_orders", order: "desc" });
    };
    // A view nobody is in is noise, and one the plan does not open belongs on the computer's page with its offer.
    const views = SEGMENTS.filter((view) => view.id === "all" || view.id === active || ((insights.allowed || !INSIGHT_SEGMENTS.includes(view.id)) && !!stats && view.count(stats) > 0));

    const list = () => {
        if (isPending) return <CustomerRowsOutline />;
        if (error && !data) {
            const failure = failureHint(error);
            return <PhoneEmpty alert name="failed" icon={failure.kind === "network" ? WifiOff : CloudAlert} title={t("customers.loadFailed")} text={failure.hint} action={{ label: t("phone.home.retry"), onClick: () => void refetch() }} />;
        }
        if (customers.length > 0) {
            return (
                <>
                    <CustomersList customers={customers} coloured={insights.allowed} hasMore={hasNextPage && !isFetchNextPageError} loadingMore={isFetchingNextPage} onMore={more} />
                    {isFetchNextPageError && <button type="button" onClick={more} className="mt-3 min-h-[54px] w-full rounded-[20px] bg-(--card-bg) text-[16px] font-bold text-foreground">{t("phone.home.retry")}</button>}
                </>
            );
        }
        if (!filtered) return <PhoneEmpty name="noCustomers" icon={Users} title={t("customers.empty.title")} text={t("customers.empty.body")} />;
        return <PhoneEmpty name="noResults" icon={SearchX} title={t("phone.customers.noMatch")} action={{ label: t("phone.orders.dropAll"), onClick: () => { setSearch(""); pick(SEGMENTS[0]); } }} />;
    };

    return (
        <div data-testid="phone-customers" dir={dir} className={cn(balooArabic.variable, "space-y-3 px-4 pb-6 pt-1")}>
            <div className="flex items-center gap-2">
                <PhoneSearchField value={rawSearch} onChange={setSearch} placeholder={t("phone.customers.search")} clearLabel={t("customers.search.clear")} />
                <QuietLink href={FULL_CUSTOMERS_HREF} aria-label={t("phone.products.fullTools")} className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-(--card-bg) text-foreground active:scale-95">
                    <SlidersHorizontal className="h-5 w-5" aria-hidden="true" />
                </QuietLink>
            </div>
            <PhonePills
                className="-mx-4 -mt-2 mb-1"
                pills={views.map((view) => ({ id: view.id, label: segmentLabel(view.id, t), count: stats ? view.count(stats) : null, on: view.id === active, pick: () => pick(view) }))}
            />
            <PhonePullRefresh onRefresh={() => queryClient.invalidateQueries({ queryKey: ["customers"] })}>{list()}</PhonePullRefresh>
        </div>
    );
}
