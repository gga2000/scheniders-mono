"use client";

import { ArrowRight, Check } from "lucide-react";
import { ProductThumb } from "@/components/offers/offers-ui";
import { IqdInput } from "@/components/products/editor/iqd-input";
import { useLanguage } from "@/hooks/use-language";
import { raisedWebsitePrice, type RiseRow } from "@/lib/products/cost-rise";
import { cn, formatCount } from "@/lib/utils";

interface CostRiseTableRowProps {
    row: RiseRow;
    on: boolean;
    price: number;
    onToggle: () => void;
    onPrice: (price: number) => void;
}

const signed = (n: number) => `${n < 0 ? "−" : ""}${formatCount(Math.abs(n))}`;

export function CostRiseTableRow({ row, on, price, onToggle, onPrice }: CostRiseTableRowProps) {
    const { t } = useLanguage();
    const website = raisedWebsitePrice(row, price);
    const before = row.price - row.oldCost;
    const after = price - row.newCost;
    return (
        <tr className={cn("border-b border-[var(--card-border)] align-middle last:border-0", !on && "opacity-45")} data-testid="cost-rise-row">
            <td className="py-3">
                <button
                    type="button"
                    role="checkbox"
                    aria-checked={on}
                    aria-label={row.product.name}
                    onClick={onToggle}
                    className={cn("grid h-6 w-6 place-items-center rounded-lg border-2", on ? "border-transparent bg-[var(--ink)] text-white dark:bg-primary dark:text-primary-foreground" : "border-[var(--card-border)]")}
                >
                    {on && <Check className="h-4 w-4" aria-hidden="true" />}
                </button>
            </td>
            <td className="py-3 pr-4">
                <span className="flex min-w-0 items-center gap-3">
                    <ProductThumb src={row.product.image_url} size={44} />
                    <span className="flex min-w-0 flex-col">
                        <bdi className="truncate text-sm font-bold text-foreground">{row.product.name}</bdi>
                        {row.by && <span className="text-xs text-muted">{t("costRise.perUnit", { unit: t(`sellUnit.${row.by.unit}`) })}</span>}
                    </span>
                </span>
            </td>
            <td className="py-3">
                <span className="flex items-center gap-1.5 text-sm font-bold tabular-nums text-foreground">
                    <span className="font-medium text-muted">{formatCount(row.oldCost)}</span>
                    <ArrowRight className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                    {formatCount(row.newCost)}
                </span>
            </td>
            <td className="py-3 pr-4">
                <span className="flex items-center gap-2">
                    <span className="text-sm font-medium tabular-nums text-muted">{formatCount(row.price)}</span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted" aria-hidden="true" />
                    <IqdInput
                        value={price}
                        onChange={onPrice}
                        aria-label={t("costRise.newPriceOf", { name: row.product.name })}
                        className="h-10 w-24 rounded-xl border border-[var(--card-border)] bg-transparent px-3 text-[15px] font-bold tabular-nums text-foreground outline-none focus:border-[var(--ink)] dark:focus:border-primary"
                    />
                </span>
                {website !== null && row.websitePrice !== null && (
                    <span className="mt-1 block text-xs tabular-nums text-muted" dir="auto">
                        {t("costRise.website", { before: formatCount(row.websitePrice), after: formatCount(website) })}
                    </span>
                )}
            </td>
            <td className="py-3">
                <span className="flex flex-col leading-tight">
                    <span className={cn("text-[15px] font-bold tabular-nums", after < 0 ? "text-[#C81E32] dark:text-[#F87171]" : "text-foreground")}>{signed(after)}</span>
                    <span className="text-xs tabular-nums text-muted" dir="auto">
                        {t("costRise.was", { amount: signed(before) })}
                    </span>
                </span>
            </td>
        </tr>
    );
}
