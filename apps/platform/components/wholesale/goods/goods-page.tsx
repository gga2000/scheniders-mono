"use client";

import { useState } from "react";
import { DollarSign, DoorClosed, PackagePlus, ReceiptText, Search } from "lucide-react";
import { normalizeArabic } from "@scheniders/shared/arabic-search";
import { useLanguage } from "@/hooks/use-language";
import { useResting } from "@/hooks/use-resting";
import { useWholesaleGoods, useWholesaleHome, useWholesalePress } from "@/hooks/use-wholesale";
import { goodName, idleGoods } from "@/lib/wholesale/goods";
import { editItem, editRules, itemsToSave, NO_EDITS, withEdits, type PriceEdits } from "@/lib/wholesale/price-sheet";
import type { Goods } from "@/lib/wholesale/schemas";
import { cn, formatCount } from "@/lib/utils";
import { CARD, FIELD, FILL_BUTTON, LINE_BUTTON, MAIN_BUTTON } from "../look";
import { LoadState, Waiting } from "../load-state";
import { PageHead } from "../page-head";
import { useWholesaleWindow } from "../window-context";
import { GoodRow } from "./good-row";
import { IdleHill } from "./idle-hill";
import { PriceRulesCard } from "./price-rules-card";

/** Every price in one line: what it cost, what he earns, and what is left for the shop. */
export function GoodsPage() {
    const { t } = useLanguage();
    const { open, mayWrite } = useWholesaleWindow();
    const read = useWholesaleGoods(true);
    const home = useWholesaleHome().data;
    return (
        <>
            <PageHead title={t("nav.wholesaleGoods")} sub={t("wholesale.goods.sub")}>
                {mayWrite && read.data && <button type="button" onClick={() => open({ kind: "bill" })} className={LINE_BUTTON}><ReceiptText className="size-[18px]" aria-hidden="true" />{t("wholesale.bill.title")}</button>}
                {mayWrite && read.data && read.data.items.length > 0 && (
                    <>
                        {home && !home.shut && <button type="button" onClick={() => open({ kind: "shutter" })} className={LINE_BUTTON}><DoorClosed className="size-[18px]" aria-hidden="true" />{t("wholesale.shut.drop")}</button>}
                        <button type="button" onClick={() => open({ kind: "rate" })} className={cn(LINE_BUTTON, "[unicode-bidi:plaintext]")}>
                            <DollarSign className="size-[18px]" aria-hidden="true" />
                            {read.data.settings.usd_rate === null ? t("wholesale.rate.title") : t("wholesale.rate.today", { rate: formatCount(read.data.settings.usd_rate) })}
                        </button>
                        <button type="button" onClick={() => open({ kind: "fresh" })} className={cn(MAIN_BUTTON, "max-md:basis-full")}><PackagePlus className="size-[18px]" aria-hidden="true" />{t("wholesale.fresh.title")}</button>
                    </>
                )}
            </PageHead>
            <LoadState read={read} waiting={<Waiting heights={[390, 600]} />}>{(goods) => <PriceSheet goods={goods} />}</LoadState>
        </>
    );
}

const STEP = 30;

function PriceSheet({ goods }: { goods: Goods }) {
    const { t } = useLanguage();
    const { press } = useWholesalePress();
    const [search, setSearch] = useState("");
    const [steps, setSteps] = useState(1);
    const [edits, change] = useResting<PriceEdits>(NO_EDITS, (now) => press((calls) => calls.savePrices(now.rules, itemsToSave(goods, now))));
    const { rules, rows } = withEdits(goods, edits);
    const asked = normalizeArabic(search).trim();
    const found = asked ? rows.filter((row) => normalizeArabic(`${goodName(row)} ${row.short_name ?? ""}`).includes(asked)) : rows;
    const shown = found.slice(0, steps * STEP);

    if (!rows.length) return <p className={cn(CARD, "px-6 py-16 text-center font-semibold text-muted-foreground")}>{t("wholesale.goods.none")}</p>;
    return (
        <>
            <div className="grid gap-4 xl:grid-cols-[minmax(0,12fr)_minmax(0,7fr)]">
                <IdleHill goods={idleGoods(rows)} />
                <PriceRulesCard rules={rules} byHand={rows.filter((row) => row.price !== null).length} onRules={(next) => change(editRules(edits, rules, next))} />
            </div>
            <section className={cn(CARD, "px-5 pb-2 pt-4")}>
                <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-b border-(--card-border) pb-3">
                    <ul className="flex flex-wrap items-center gap-x-6 gap-y-1.5 text-sm font-semibold text-muted-foreground">
                        <li className="flex items-center gap-2"><i className="h-3.5 w-[22px] rounded-[5px] bg-[#3a322c] dark:bg-[#6b6055]" />{t("wholesale.goods.cost")}</li>
                        <li className="flex items-center gap-2"><i className="h-3.5 w-[22px] rounded-[5px] bg-[#ffc078]" />{t("wholesale.goods.yours")}</li>
                        <li className="flex items-center gap-2"><i className="h-3.5 w-[22px] rounded-[5px] border border-foreground/15 bg-[#ede4d1] dark:bg-white/15" />{t("wholesale.goods.theirs")}</li>
                    </ul>
                    {rows.length > 8 && (
                        <label className="relative w-full md:w-72">
                            <Search className="pointer-events-none absolute start-4 top-1/2 size-[18px] -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
                            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("wholesale.goods.search")} aria-label={t("wholesale.goods.search")} className={cn(FIELD, "ps-11")} />
                        </label>
                    )}
                </div>
                <ul className="divide-y divide-(--card-border)">
                    {shown.map((row) => <GoodRow key={row.key} row={row} rules={rules} onChange={(one) => change(editItem(edits, row, one))} />)}
                </ul>
                {!found.length && <p className="py-10 text-center text-sm font-medium text-muted-foreground">{t("wholesale.goods.notFound")}</p>}
                {found.length > shown.length && <div className="border-t border-(--card-border) py-3 text-center"><button type="button" onClick={() => setSteps(steps + 1)} className={FILL_BUTTON}>{t("wholesale.goods.more", { count: found.length - shown.length })}</button></div>}
            </section>
        </>
    );
}
