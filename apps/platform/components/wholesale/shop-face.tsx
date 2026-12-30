"use client";

import { HILL_TONES, HillChart } from "@scheniders/ui/hill-chart";
import { useLanguage } from "@/hooks/use-language";
import type { HomeShop } from "@/lib/wholesale/schemas";
import { SKY_OF, standingOf } from "@/lib/wholesale/standing";
import { cn } from "@/lib/utils";
import { Amount } from "./amount";
import { DISPLAY } from "./look";
import { ShopName } from "./shop-name";

/** A shop as the merchant knows it: its name, what it owes, and the way it got there. Its limit is the top of the picture. */
export function ShopFace({ shop, foot, className }: { shop: Pick<HomeShop, "name" | "balance" | "late" | "debt_limit" | "points">; foot: string; className?: string }) {
    const { t } = useLanguage();
    const tone = SKY_OF[standingOf(shop)];
    // One move alone started from nothing.
    const points = shop.points.length > 1 ? shop.points : [0, shop.points[0] ?? 0];
    const look = HILL_TONES[tone];
    return (
        <div className={cn("relative h-[236px] overflow-hidden px-5 pt-3.5", className)} style={{ background: look.sky, color: look.ink }}>
            <div className="relative z-[1]">
                <ShopName name={shop.name} className="text-[40px] leading-[1.25]" />
                <p className={cn("text-[27px] font-bold leading-tight", DISPLAY)}>
                    {shop.balance === 0 ? t("wholesale.clean") : <Amount value={Math.abs(shop.balance)} />}
                    {shop.balance < 0 && <span className="ms-2 text-base font-bold">{t("wholesale.hisWithYou")}</span>}
                </p>
            </div>
            <HillChart
                points={points.map((value, i) => ({ label: String(i + 1), value, text: "" }))}
                label={shop.name} tone={tone} highlight={points.length - 1} most={Math.max(shop.debt_limit, 1)}
                strip={{ from: 0, ground: 50 }} className="absolute! inset-x-0 bottom-0 h-[138px]"
            />
            <p className="absolute inset-x-5 bottom-3.5 truncate text-sm font-semibold text-white">{foot}</p>
        </div>
    );
}
