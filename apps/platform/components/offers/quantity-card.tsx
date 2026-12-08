"use client";

import { Pencil } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { hiddenReason, storePrice, type OfferProduct } from "@/lib/offers/offers-view";
import { unitOf, type Rung } from "@/lib/offers/quantity-ladder";
import { cn, formatIQD } from "@/lib/utils";
import { CARD, ICON_BTN, ProductThumb } from "./offers-ui";

/** One product's quantity offer on the Offers page: its steps with the
 *  price per piece, and how many of its last 30 days' orders took 2+. */
export function QuantityCard({
    product,
    rungs,
    took,
    canEdit,
    onEdit,
}: {
    product: OfferProduct | undefined;
    rungs: readonly Rung[];
    took: { orders: number; multi: number } | undefined;
    canEdit: boolean;
    onEdit: () => void;
}) {
    const { t } = useLanguage();
    const hidden = hiddenReason(product);
    return (
        <article className={cn(CARD, "flex flex-col gap-3 p-4")} data-testid={`offer-qty-${product?.id ?? "missing"}`}>
            <div className="flex items-start gap-3">
                <ProductThumb src={product?.image_url} size={44} />
                <div className="min-w-0 flex-1">
                    <p className="truncate text-left text-sm font-bold text-foreground" dir="auto">
                        {product?.name ?? "…"}
                    </p>
                    {product && (
                        <p className="text-left text-xs text-muted" dir="auto">
                            {t("offers.qty.ed.one", {
                                price: formatIQD(storePrice(product)),
                            })}
                        </p>
                    )}
                </div>
                {canEdit && (
                    <button
                        type="button"
                        onClick={onEdit}
                        className={ICON_BTN}
                        aria-label={t("offers.card.edit")}
                        title={t("offers.card.edit")}
                        data-testid={`offer-qty-${product?.id ?? "missing"}-edit`}
                    >
                        <Pencil className="h-4 w-4" aria-hidden="true" />
                    </button>
                )}
            </div>
            <ul className="flex flex-col gap-1 rounded-2xl bg-[var(--card-border)]/25 px-3 py-2">
                {rungs.map((r) => (
                    <li key={r.pieces} className="flex items-baseline justify-between gap-2 text-sm" dir="auto">
                        <span className="font-semibold text-foreground">
                            {t(r.pieces === 2 ? "offers.qty.rung.two" : "offers.qty.rung.few", { pieces: r.pieces, total: formatIQD(r.total) })}
                        </span>
                        <span className="text-xs tabular-nums text-muted">{t("offers.qty.perPiece", { price: formatIQD(unitOf(r)) })}</span>
                    </li>
                ))}
            </ul>
            <p className="text-left text-xs text-muted" dir="auto">
                {took && took.orders > 0
                    ? t("offers.qty.took", {
                          multi: took.multi.toLocaleString("en-US"),
                          orders: took.orders.toLocaleString("en-US"),
                      })
                    : t("offers.qty.tookNone")}
            </p>
            {hidden && hidden !== "by_variant" && (
                <p className="rounded-xl bg-[var(--card-border)]/40 px-3 py-2 text-left text-xs text-foreground" dir="auto">
                    {t(`offers.hidden.${hidden}`)}
                </p>
            )}
        </article>
    );
}
