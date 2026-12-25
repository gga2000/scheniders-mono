"use client";

import Link from "next/link";
import { Gift, Layers, Percent, type LucideIcon } from "lucide-react";
import { ProductThumb } from "@/components/offers/offers-ui";
import { Tooltip } from "@/components/ui/tooltip";
import { useLanguage } from "@/hooks/use-language";
import { addOnHref } from "@/lib/offers/add-on-link";
import type { SleepRow } from "@/lib/products/stock-pulse";
import type { Product } from "@/lib/supabase";
import { cn, formatIQD } from "@/lib/utils";
import { useStockWords } from "./use-stock-words";

/** An add-on this cheap reads as a gift; the checkout takes no price of zero. */
const TOKEN_PRICE = 1000;

interface SleepRowLineProps {
    row: SleepRow;
    /** The best sellers it can ride with, the best first. */
    carriers: readonly Product[];
    inMoney: boolean;
    canEdit: boolean;
    money: (iqd: number) => string;
}

const shortName = (product: Product) => product.short_name?.trim() || product.name;

function WayOut({ href, icon: Icon, label, tip, first = false }: { href: string; icon: LucideIcon; label: string; tip: string; first?: boolean }) {
    return (
        <Tooltip content={tip}>
            <Link
                href={href}
                className={cn(
                    "inline-flex h-10 max-w-[210px] items-center gap-2 rounded-xl px-3.5 text-sm font-semibold transition-colors",
                    first
                        ? "bg-[var(--ink)] text-white hover:opacity-90 dark:bg-[var(--button-primary)] dark:text-[var(--primary-fg)]"
                        : "border border-[var(--card-border)] text-foreground hover:border-[var(--ink)] dark:hover:border-white/50",
                )}
            >
                <Icon className="h-4 w-4 shrink-0" aria-hidden />
                <span dir="auto" className="truncate">
                    {label}
                </span>
            </Link>
        </Tooltip>
    );
}

/** One sleeping product: how long, how much, and three ways to wake it. */
export function SleepRowLine({ row, carriers, inMoney, canEdit, money }: SleepRowLineProps) {
    const { t } = useLanguage();
    const words = useStockWords();
    const { product, days, since, pieces, cost } = row;
    const carrier = carriers[0];
    const long = t("stockTab.days", { count: days });
    return (
        <li className="grid grid-cols-[56px_minmax(160px,1fr)_110px_auto] items-center gap-x-5 px-6 py-4" data-testid="stock-sleep-row">
            <ProductThumb src={product.image_url} size={56} />
            <div className="min-w-0">
                <p dir="auto" className="truncate text-left text-base font-bold text-foreground">
                    {product.name}
                </p>
                <p dir="auto" className="text-left text-sm text-muted">
                    {t(since === "sale" ? "stockTab.sleep.lastSale" : "stockTab.sleep.neverSold", { days: long })}
                </p>
            </div>
            <div className="text-left">
                <p className="text-base font-bold tabular-nums text-foreground">{inMoney && cost !== null ? money(cost) : words.pieces(product, pieces)}</p>
                {inMoney && (
                    <p className="text-sm text-muted">{cost === null ? t("stockTab.sleep.noCost") : words.pieces(product, pieces)}</p>
                )}
            </div>
            {canEdit && (
                <div className="flex items-center gap-2">
                    <WayOut first href={`/offers/builder?new=discount&product=${product.id}`} icon={Percent} label={t("stockTab.sleep.offer")} tip={t("stockTab.sleep.offerTip")} />
                    {carrier && (
                        <>
                            <WayOut
                                href={addOnHref({ offerId: product.id, withIds: [carrier.id] })}
                                icon={Layers}
                                label={t("stockTab.sleep.carry", { name: shortName(carrier) })}
                                tip={t("stockTab.sleep.carryTip", { name: shortName(carrier) })}
                            />
                            <WayOut
                                href={addOnHref({ offerId: product.id, withIds: carriers.map((c) => c.id), price: TOKEN_PRICE })}
                                icon={Gift}
                                label={t("stockTab.sleep.token", { price: formatIQD(TOKEN_PRICE) })}
                                tip={t("stockTab.sleep.tokenTip")}
                            />
                        </>
                    )}
                </div>
            )}
        </li>
    );
}
