"use client";

import { Banknote, Plus } from "lucide-react";
import { QuietLink } from "@/components/layout/quiet-link";
import { useLanguage } from "@/hooks/use-language";
import { standingOf } from "@/lib/wholesale/standing";
import { owedInAll } from "@/lib/wholesale/shops-view";
import type { HomeShop } from "@/lib/wholesale/schemas";
import { cn } from "@/lib/utils";
import { Amount } from "../amount";
import { CARD, DISPLAY, FILL_BUTTON, GREEN_WORDS, MAIN_BUTTON, RED_WORDS } from "../look";
import { ShopName } from "../shop-name";
import { shopPlace } from "../shop-place";
import { useWholesaleWindow } from "../window-context";
import { LimitBar, ShopState } from "./shop-state";

const COLUMNS = "grid grid-cols-[minmax(0,1.5fr)_130px_minmax(120px,1fr)_minmax(0,1.3fr)_auto] items-center gap-4 max-lg:grid-cols-[minmax(0,1fr)_auto_auto]";
const MONEY_WORDS = { late: RED_WORDS, owes: "text-foreground", clean: GREEN_WORDS } as const;

/** The same shops, one line each, with what they all owe at the end. */
export function ShopRows({ today, shops, all }: { today: string; shops: readonly HomeShop[]; all: readonly HomeShop[] }) {
    const { t, language } = useLanguage();
    const { open, mayWrite } = useWholesaleWindow();
    const late = all.reduce((sum, shop) => sum + shop.late, 0);
    return (
        <div className={cn(CARD, "overflow-hidden")}>
            <ul className="divide-y divide-(--card-border)">
                {shops.map((shop) => (
                    <li key={shop.id} className={cn(COLUMNS, "relative px-5 py-3 hover:bg-foreground/[0.03]")}>
                        <QuietLink href={`/wholesale/shops/${shop.id}`} aria-label={shop.name} className="absolute inset-0" />
                        <div className="min-w-0">
                            <ShopName name={shop.name} />
                            <span className="[unicode-bidi:plaintext] block truncate text-sm font-medium text-muted-foreground">{shopPlace(shop, language)}</span>
                        </div>
                        <p className={cn("text-right text-[22px] font-bold leading-none", DISPLAY, MONEY_WORDS[standingOf(shop)])}>{shop.balance > 0 ? <Amount value={shop.balance} /> : shop.balance < 0 ? <Amount value={shop.balance} sign /> : t("wholesale.clean")}</p>
                        <div className="max-lg:hidden"><LimitBar shop={shop} /></div>
                        <p className="truncate text-sm font-semibold max-lg:hidden"><ShopState today={today} shop={shop} /></p>
                        {mayWrite && (
                            <div className="relative flex gap-2 max-md:hidden">
                                <button type="button" title={t("wholesale.list.new")} aria-label={t("wholesale.list.new")} onClick={() => open({ kind: "list", shopId: shop.id })} className={cn(MAIN_BUTTON, "w-11 px-0")}><Plus className="size-4" aria-hidden="true" /></button>
                                <button type="button" title={t("wholesale.pay.take")} aria-label={t("wholesale.pay.take")} onClick={() => open({ kind: "pay", shopId: shop.id })} className={cn(FILL_BUTTON, "w-11 px-0")}><Banknote className="size-[18px]" aria-hidden="true" /></button>
                            </div>
                        )}
                    </li>
                ))}
            </ul>
            <p className="flex flex-wrap items-baseline gap-x-6 gap-y-1 border-t border-(--card-border) bg-[#faf7f0] dark:bg-white/[0.03] px-5 py-3.5 text-sm font-semibold text-muted-foreground">
                <span>{t("wholesale.shops.count", { count: all.length })}</span>
                <span className="[unicode-bidi:plaintext]">{t("wholesale.owed.title")} <Amount value={owedInAll(all)} className={cn("ms-1 text-lg font-bold text-foreground", DISPLAY)} /></span>
                {late > 0 && <span className="[unicode-bidi:plaintext]">{t("wholesale.late")} <Amount value={late} className={cn("ms-1 text-lg font-bold", DISPLAY, RED_WORDS)} /></span>}
            </p>
        </div>
    );
}
