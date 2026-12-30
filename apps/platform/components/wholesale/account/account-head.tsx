"use client";

import { ArrowLeft, Banknote, Pencil, Plus, ReceiptText } from "lucide-react";
import { formatIraqiPhoneDisplay } from "@scheniders/shared";
import { QuietLink } from "@/components/layout/quiet-link";
import { useLanguage } from "@/hooks/use-language";
import type { AccountShop } from "@/lib/wholesale/schemas";
import { cn } from "@/lib/utils";
import { LINE_BUTTON, MAIN_BUTTON } from "../look";
import { ShopName } from "../shop-name";
import { shopPlace } from "../shop-place";
import { useWholesaleWindow } from "../window-context";

const ROUND = "grid size-11 shrink-0 place-items-center rounded-full border border-(--card-border) bg-white text-foreground hover:bg-foreground/[0.05] dark:bg-white/[0.05] dark:hover:bg-white/[0.1]";

export function AccountHead({ shop }: { shop: AccountShop }) {
    const { t, language } = useLanguage();
    const { open, mayWrite } = useWholesaleWindow();
    const place = shopPlace(shop, language);
    return (
        <header className="flex flex-wrap items-center gap-x-4 gap-y-3">
            <QuietLink href="/wholesale/shops" aria-label={t("wholesale.account.back")} className={cn(ROUND, "max-md:hidden")}><ArrowLeft className="size-5" aria-hidden="true" /></QuietLink>
            <h1 className="min-w-0"><ShopName name={shop.name} className="text-[46px] leading-[1.15] max-md:text-[36px]" /></h1>
            {mayWrite && <button type="button" title={t("wholesale.shop.edit")} aria-label={t("wholesale.shop.edit")} onClick={() => open({ kind: "shop", shopId: shop.id })} className={ROUND}><Pencil className="size-[17px]" aria-hidden="true" /></button>}
            <div className="min-w-0 flex-1 text-sm font-medium text-muted-foreground max-md:basis-full">
                {(shop.contact || shop.level === "big") && (
                    <p className="flex items-center gap-2 text-[15px] font-bold text-foreground">
                        {shop.contact && <bdi className="truncate">{shop.contact}</bdi>}
                        {shop.level === "big" && <span className="shrink-0 rounded-full bg-[#f1ebdf] dark:bg-white/[0.08] px-2.5 py-0.5 text-[13px]">{t("wholesale.level.big")}</span>}
                    </p>
                )}
                {place && <p className="truncate">{place}</p>}
                {shop.phone && <p><bdi dir="ltr" className="tabular-nums">{formatIraqiPhoneDisplay(shop.phone)}</bdi></p>}
            </div>
            <div className="flex flex-wrap gap-2.5 max-md:w-full max-md:*:flex-1">
                <button type="button" onClick={() => open({ kind: "statement", shopId: shop.id })} className={LINE_BUTTON}><ReceiptText className="size-[18px]" aria-hidden="true" />{t("wholesale.statement")}</button>
                {mayWrite && !shop.archived && (
                    <>
                        <button type="button" onClick={() => open({ kind: "pay", shopId: shop.id })} className={LINE_BUTTON}><Banknote className="size-[18px]" aria-hidden="true" />{t("wholesale.pay.take")}</button>
                        <button type="button" onClick={() => open({ kind: "list", shopId: shop.id })} className={cn(MAIN_BUTTON, "max-md:basis-full")}><Plus className="size-[18px]" aria-hidden="true" />{t("wholesale.list.new")}</button>
                    </>
                )}
            </div>
        </header>
    );
}
