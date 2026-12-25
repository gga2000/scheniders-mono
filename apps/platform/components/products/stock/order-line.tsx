"use client";

import { RotateCcw, X } from "lucide-react";
import { productSoldBy } from "@scheniders/shared";
import { ProductThumb } from "@/components/offers/offers-ui";
import { UnitPriceInput } from "@/components/products/editor/unit-price-input";
import { useLanguage } from "@/hooks/use-language";
import { piecesOf, splitOverSizes, type BuyRow } from "@/lib/products/buy-plan";
import { cn, formatIQD } from "@/lib/utils";
import { QuantityStepper } from "./quantity-stepper";
import { SizeSplit } from "./size-split";
import { useStockWords } from "./use-stock-words";

interface OrderLineProps {
    row: BuyRow;
    pieces: readonly number[];
    /** What a piece of each unit costs; null = not known yet. */
    costs: readonly (number | null)[];
    canSeeCost: boolean;
    onPieces: (pieces: number[]) => void;
    onUnitCost: (cost: number) => void;
    onRemove: () => void;
}

/** One product to buy: why, how many, and for a product with sizes how many of each. */
export function OrderLine({ row, pieces, costs, canSeeCost, onPieces, onUnitCost, onRemove }: OrderLineProps) {
    const { t } = useLanguage();
    const words = useStockWords();
    const { product, units, suggested } = row;
    const by = productSoldBy(product);
    const total = piecesOf(pieces);
    const sized = units[0]?.variantId != null;
    const have = units.reduce((n, u) => n + u.have, 0);
    const coming = units.reduce((n, u) => n + u.coming, 0);
    const edited = suggested.some((n, i) => n !== pieces[i]);
    // Sizes bought at different prices have no one price to type over.
    const unitCost = costs.every((c) => c === costs[0]) ? costs[0] : undefined;
    const costLabel = by ? t("stockTab.order.costOf", { unit: t(`sellUnit.${by.unit}`) }) : t("stockTab.order.unitCost");
    const money = pieces.reduce((n, x, i) => n + x * (costs[i] ?? 0), 0);
    const soon = row.daysLeft <= row.leadDays;
    const back = t("stockTab.order.suggested", { n: words.count(product, piecesOf(suggested)) });

    const facts = [
        row.rate > 0 ? words.rate(product, row.rate) : null,
        have < 0 ? t("stockTab.order.owed", { n: words.count(product, -have) }) : t("stockTab.order.have", { n: words.count(product, have) }),
        coming > 0 ? t("stockTab.order.coming", { n: words.count(product, coming) }) : null,
    ].filter(Boolean);

    return (
        <li className="px-6 py-4" data-testid="stock-order-line">
            <div className="grid grid-cols-[52px_minmax(0,1fr)_auto_150px_36px] items-center gap-x-4">
                <ProductThumb src={product.image_url} size={52} />
                <div className="min-w-0">
                    <p dir="auto" className="truncate text-left text-base font-bold text-foreground">
                        {product.name}
                    </p>
                    <p dir="auto" className="text-left text-sm text-muted">
                        <span className={cn("font-bold", soon ? "text-[#C81E32] dark:text-[#F87171]" : "text-foreground")}>{words.rowLeft(row)}</span>
                        {" · "}
                        {facts.join(" · ")}
                    </p>
                </div>
                <div className="flex items-center gap-1.5">
                    <button
                        type="button"
                        onClick={() => onPieces([...suggested])}
                        aria-label={back}
                        title={back}
                        className={cn("grid h-9 w-9 place-items-center rounded-xl text-muted hover:text-foreground", !edited && "invisible")}
                    >
                        <RotateCcw className="h-4 w-4" aria-hidden />
                    </button>
                    <QuantityStepper by={by} value={total} label={t("stockTab.order.qty", { name: product.name })} onChange={(n) => onPieces(sized ? splitOverSizes(n, units) : [n])} />
                </div>
                {canSeeCost ? (
                    <div className="text-left">
                        <p className="whitespace-nowrap text-base font-bold tabular-nums text-foreground">{money > 0 ? formatIQD(money) : "—"}</p>
                        {unitCost === undefined ? (
                            <p className="text-xs text-muted">{t("stockTab.order.costBySize")}</p>
                        ) : (
                            <label className="flex items-center gap-1 whitespace-nowrap text-xs text-muted">
                                {costLabel}
                                <UnitPriceInput
                                    by={by}
                                    value={unitCost ?? 0}
                                    onChange={onUnitCost}
                                    aria-label={`${costLabel} ${product.name}`}
                                    className={cn(
                                        "w-0 min-w-0 flex-1 border-b bg-transparent text-sm font-semibold tabular-nums text-foreground outline-none focus:border-[var(--ink)] dark:focus:border-white/60",
                                        unitCost ? "border-[var(--card-border)]" : "border-[#d91f36]",
                                    )}
                                />
                            </label>
                        )}
                    </div>
                ) : (
                    <span />
                )}
                <button type="button" onClick={onRemove} aria-label={t("stockTab.order.remove")} title={t("stockTab.order.remove")} className="grid h-9 w-9 place-items-center rounded-xl text-muted hover:bg-[var(--card-border)]/50 hover:text-foreground">
                    <X className="h-4 w-4" aria-hidden />
                </button>
            </div>
            {sized && (
                <div className="mt-3 pl-[68px]">
                    <SizeSplit units={units} pieces={pieces} onChange={onPieces} />
                </div>
            )}
        </li>
    );
}
