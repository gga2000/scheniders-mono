"use client";

import { useRef, useState } from "react";
import { Plus, Store } from "lucide-react";
import { useWholesaleHome } from "@/hooks/use-wholesale";
import { useLanguage } from "@/hooks/use-language";
import type { ShopFilter } from "@/lib/wholesale/shops-view";
import type { Home } from "@/lib/wholesale/schemas";
import { cn } from "@/lib/utils";
import { AskToday } from "../ask-today";
import { LoadState, Waiting } from "../load-state";
import { CARD, DISPLAY, LINE_BUTTON, MAIN_BUTTON } from "../look";
import { PageHead } from "../page-head";
import { useWholesaleWindow } from "../window-context";
import { AwayShops } from "./away-shops";
import { GoneQuiet } from "./gone-quiet";
import { OwedHill } from "./owed-hill";
import { ShopList } from "./shop-list";

/** «المحلات»: what every shop owes on one hill, who to ask today, and a face for each shop. */
export function ShopsPage() {
    const { t } = useLanguage();
    const read = useWholesaleHome();
    const { open, mayWrite } = useWholesaleWindow();
    const shops = read.data?.shops.length ?? 0;
    return (
        <>
            <PageHead title={t("nav.wholesaleShops")} sub={shops ? t("wholesale.shops.sub", { count: shops }) : t("wholesale.shops.subNone")}>
                {mayWrite && (
                    <>
                        <button type="button" onClick={() => open({ kind: "shop" })} className={LINE_BUTTON}><Store className="size-[18px]" aria-hidden="true" />{t("wholesale.shop.new")}</button>
                        {shops > 0 && <button type="button" onClick={() => open({ kind: "list" })} className={MAIN_BUTTON}><Plus className="size-[18px]" aria-hidden="true" />{t("wholesale.list.new")}</button>}
                    </>
                )}
            </PageHead>
            <LoadState read={read} waiting={<Waiting heights={[430, 430]} className="lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]" />}>
                {(home) => (home.shops.length ? <Shops home={home} /> : <FirstShop home={home} />)}
            </LoadState>
        </>
    );
}

function Shops({ home }: { home: Home }) {
    const [filter, setFilter] = useState<ShopFilter>("all");
    const list = useRef<HTMLElement>(null);
    const showAsks = () => {
        setFilter("ask");
        list.current?.scrollIntoView({ block: "start", behavior: "smooth" });
    };
    return (
        <>
            <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] 2xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
                <OwedHill home={home} />
                <div className="flex flex-col gap-4">
                    <AskToday home={home} onAll={showAsks} className="flex-1" />
                    <GoneQuiet home={home} />
                </div>
            </div>
            <ShopList ref={list} home={home} filter={filter} onFilter={setFilter} />
            <AwayShops away={home.away} />
        </>
    );
}

/** Before the first shop: the one thing to do. */
function FirstShop({ home }: { home: Home }) {
    const { t } = useLanguage();
    const { open, mayWrite } = useWholesaleWindow();
    return (
        <>
            <div className={cn(CARD, "flex min-h-[420px] flex-col items-center justify-center gap-2 px-6 py-14 text-center")}>
                <span className="mb-3 grid size-20 place-items-center rounded-full bg-[#d91f36] text-white"><Store className="size-9" aria-hidden="true" /></span>
                <h2 className={cn("text-[30px] font-bold leading-tight text-foreground", DISPLAY)}>{t("wholesale.first.title")}</h2>
                <p className="max-w-[44ch] text-base text-muted-foreground">{t("wholesale.first.body")}</p>
                {mayWrite && <button type="button" onClick={() => open({ kind: "shop" })} className={cn(MAIN_BUTTON, "mt-5 min-h-13 px-7 text-base")}><Plus className="size-5" aria-hidden="true" />{t("wholesale.first.add")}</button>}
            </div>
            <AwayShops away={home.away} />
        </>
    );
}
