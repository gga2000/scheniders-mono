"use client";

import { useDeferredValue, useState, type Ref } from "react";
import { ChevronDown, LayoutGrid, Rows3, Search } from "lucide-react";
import { governorateLabel } from "@scheniders/shared";
import { usePersistedToggle } from "@/hooks/use-persisted-toggle";
import { useLanguage } from "@/hooks/use-language";
import { matchesShop, SHOP_FILTERS, SHOP_SORTS, shopsBy, sortShops, type ShopFilter, type ShopSort } from "@/lib/wholesale/shops-view";
import type { Home } from "@/lib/wholesale/schemas";
import { cn } from "@/lib/utils";
import { DISPLAY, FIELD, FILL_BUTTON, LINE_BUTTON } from "../look";
import { ShopCard } from "./shop-card";
import { ShopRows } from "./shop-rows";

/** Every shop has a hill of its own, so a merchant with hundreds sees them in steps. */
const STEP = 48;

const FILTER_KEY: Record<ShopFilter, string> = { all: "wholesale.filter.all", ask: "wholesale.filter.ask", trial: "wholesale.filter.trial", over: "wholesale.filter.over", gone: "wholesale.filter.gone", clean: "wholesale.filter.clean" };
const SORT_KEY: Record<ShopSort, string> = { late: "wholesale.sort.late", most: "wholesale.sort.most", oldest: "wholesale.sort.oldest", name: "wholesale.sort.name" };

export function ShopList({ home, filter, onFilter, ref }: { home: Home; filter: ShopFilter; onFilter: (filter: ShopFilter) => void; ref: Ref<HTMLElement> }) {
    const { t, language } = useLanguage();
    const [rows, switchView] = usePersistedToggle("wholesale-shops-rows");
    const [typed, setTyped] = useState("");
    const search = useDeferredValue(typed);
    const [sort, setSort] = useState<ShopSort>("late");
    const [steps, setSteps] = useState(1);
    const by = shopsBy(home);
    const found = sortShops(by[filter].filter((shop) => matchesShop(shop, shop.city ? governorateLabel(shop.city, language) : "", search)), sort);
    const shown = found.slice(0, steps * STEP);

    return (
        <section ref={ref} className="scroll-mt-24">
            <div className="flex items-center justify-between gap-3 pb-3 pt-2">
                <h2 className={cn("text-[21px] font-bold text-foreground", DISPLAY)}>{t("wholesale.shops.all")}</h2>
                <div role="group" aria-label={t("wholesale.view")} className="flex rounded-[15px] bg-[#e7decf] dark:bg-white/[0.1] p-1">
                    {([[false, LayoutGrid, t("wholesale.view.cards")], [true, Rows3, t("wholesale.view.rows")]] as const).map(([value, Icon, name]) => (
                        <button key={name} type="button" title={name} aria-label={name} aria-pressed={rows === value} onClick={() => { if (rows !== value) switchView(); }} className="grid h-10 w-11 place-items-center rounded-[12px] text-foreground aria-pressed:bg-foreground aria-pressed:text-(--background)">
                            <Icon className="size-5" aria-hidden="true" />
                        </button>
                    ))}
                </div>
            </div>
            <div className="mb-4 flex flex-wrap items-center gap-2.5">
                <label className="relative w-[250px] max-md:w-full">
                    <Search className="pointer-events-none absolute start-4 top-1/2 size-[18px] -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                    <input type="search" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={t("wholesale.shops.search")} aria-label={t("wholesale.shops.search")} className={cn(FIELD, "rounded-full ps-11")} />
                </label>
                <div role="group" aria-label={t("wholesale.filter")} className="flex gap-1 max-md:-mx-4 max-md:w-[100vw] max-md:overflow-x-auto max-md:px-4 max-md:[scrollbar-width:none]">
                    {SHOP_FILTERS.filter((key) => by[key].length > 0 || key === filter).map((key) => (
                        <button key={key} type="button" aria-pressed={filter === key} onClick={() => onFilter(filter === key ? "all" : key)} className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-bold text-muted-foreground hover:bg-foreground/[0.06] aria-pressed:bg-foreground aria-pressed:text-(--background)">
                            {t(FILTER_KEY[key])}<span className={cn("text-[15px]", DISPLAY)}>{by[key].length}</span>
                        </button>
                    ))}
                </div>
                <label className="relative ms-auto">
                    <select value={sort} onChange={(e) => setSort(SHOP_SORTS.find((key) => key === e.target.value) ?? "late")} aria-label={t("wholesale.sort")} className="h-11 appearance-none rounded-full bg-[#e7decf] dark:bg-white/[0.1] ps-4 pe-10 text-sm font-bold text-foreground outline-none focus-visible:ring-2 focus-visible:ring-foreground">
                        {SHOP_SORTS.map((key) => <option key={key} value={key}>{t(SORT_KEY[key])}</option>)}
                    </select>
                    <ChevronDown className="pointer-events-none absolute end-3.5 top-1/2 size-4 -translate-y-1/2" aria-hidden="true" />
                </label>
            </div>
            {!found.length ? (
                <div className="flex flex-wrap items-center justify-center gap-3 py-12">
                    <p className={cn("text-[21px] font-bold text-foreground", DISPLAY)}>{t("wholesale.shops.notFound")}</p>
                    <button type="button" onClick={() => { setTyped(""); onFilter("all"); }} className={LINE_BUTTON}>{t("wholesale.shops.showAll")}</button>
                </div>
            ) : rows ? (
                <ShopRows today={home.today} shops={shown} all={found} />
            ) : (
                <div className="grid gap-[18px] sm:grid-cols-2 xl:grid-cols-3 min-[1700px]:grid-cols-4">{shown.map((shop) => <ShopCard key={shop.id} today={home.today} shop={shop} />)}</div>
            )}
            {found.length > shown.length && <button type="button" onClick={() => setSteps(steps + 1)} className={cn(FILL_BUTTON, "mx-auto mt-5 flex")}>{t("wholesale.shops.more", { count: found.length - shown.length })}</button>}
        </section>
    );
}
