"use client";

import { Banknote, Clock, Plus } from "lucide-react";
import { QuietLink } from "@/components/layout/quiet-link";
import { useLanguage } from "@/hooks/use-language";
import type { HomeShop } from "@/lib/wholesale/schemas";
import { cn } from "@/lib/utils";
import { CARD, FILL_BUTTON, MAIN_BUTTON } from "../look";
import { ShopFace } from "../shop-face";
import { shopPlace } from "../shop-place";
import { useWholesaleWindow } from "../window-context";
import { LimitBar, ShopState } from "./shop-state";

export function ShopCard({ today, shop }: { today: string; shop: HomeShop }) {
    const { t, language } = useLanguage();
    const { open, mayWrite } = useWholesaleWindow();
    return (
        <article className={cn(CARD, "relative flex flex-col overflow-hidden transition-shadow hover:shadow-[0_14px_32px_#0002]")}>
            <QuietLink href={`/wholesale/shops/${shop.id}`} aria-label={shop.name} className="absolute inset-0 z-[2] rounded-[inherit]" />
            <ShopFace shop={shop} foot={shopPlace(shop, language)} />
            <div className="flex flex-1 flex-col gap-2.5 px-5 pb-[18px] pt-5">
                <LimitBar shop={shop} />
                <p className="flex min-w-0 items-center gap-2 text-sm font-semibold text-muted-foreground"><Clock className="size-[17px] shrink-0" aria-hidden="true" /><ShopState today={today} shop={shop} className="truncate" /></p>
                {mayWrite && (
                    <div className="relative z-[3] mt-auto flex gap-2 pt-1">
                        <button type="button" onClick={() => open({ kind: "list", shopId: shop.id })} className={cn(MAIN_BUTTON, "flex-1")}><Plus className="size-4" aria-hidden="true" />{t("wholesale.list")}</button>
                        <button type="button" onClick={() => open({ kind: "pay", shopId: shop.id })} className={cn(FILL_BUTTON, "flex-1")}><Banknote className="size-[18px]" aria-hidden="true" />{t("wholesale.pay")}</button>
                    </div>
                )}
            </div>
        </article>
    );
}
