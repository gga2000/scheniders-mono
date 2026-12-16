"use client";

import { Package, ShoppingBag, Truck } from "lucide-react";
import { evaluateOffers, type OfferGroup, type OfferRule } from "@scheniders/shared";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { isDeliveryReward, type OfferDraft } from "@/lib/offers/builder-model";
import { cn, formatIQD } from "@/lib/utils";
import { ProductThumb } from "../offers-ui";

export interface PhoneProduct {
    id: string;
    name: string;
    image: string | null;
    price: number;
}

interface Props {
    draft: OfferDraft;
    /** The draft as the store engine reads it; null while it is incomplete. */
    rule: OfferRule | null;
    groups: readonly OfferGroup[];
    /** The offer's products, cheapest first is not assumed: the first two are shown. */
    products: readonly PhoneProduct[];
    /** The highest delivery fee the shop charges before the offer. */
    deliveryFee: number;
    /** Shown on the dark stage: light title, a frame that stands off the ink. */
    onStage?: boolean;
}

/**
 * The shopper's phone as the offer changes it, priced by the store's own
 * engine. A price offer shows the product card with the old price struck;
 * a delivery offer shows the cart with its delivery line and the store's
 * free-delivery strip.
 */
export function BuilderPhone({ draft, rule, groups, products, deliveryFee, onStage = false }: Props) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const now = new Date();
    const delivery = isDeliveryReward(draft.rewardKind);
    const cart = products.slice(0, 2).map((p) => ({ productId: p.id, unitPrice: p.price, quantity: 1 }));
    const outcome = rule ? evaluateOffers([rule], groups, { lines: cart, baseDeliveryFee: deliveryFee, governorate: draft.governorates[0] ?? null, now }) : null;
    const subtotal = cart.reduce((s, l, i) => s + (outcome?.lines[i]?.unitPrice ?? l.unitPrice), 0);
    const fee = outcome?.deliveryFee ?? deliveryFee;
    const conditionMet = !outcome?.skipped.some((x) => x.reason === "condition");
    const first = products[0];
    const firstPrice = outcome?.lines[0]?.unitPrice ?? first?.price ?? 0;

    const banner =
        draft.rewardKind === "free_delivery"
            ? draft.minSubtotalIqd
                ? t("ob.phone.banner", { amount: formatIQD(draft.minSubtotalIqd) })
                : t("ob.phone.bannerAll")
            : draft.rewardKind === "delivery_fee" && draft.rewardValue !== null
              ? draft.minSubtotalIqd
                  ? t("ob.phone.bannerFee", { fee: formatIQD(draft.rewardValue), amount: formatIQD(draft.minSubtotalIqd) })
                  : t("ob.phone.bannerFeeAll", { fee: formatIQD(draft.rewardValue) })
              : null;

    return (
        <div className="flex flex-col items-center gap-3" data-testid="ob-phone">
            <span className={cn("text-xs font-semibold uppercase tracking-[0.14em]", onStage ? "text-white/55" : "text-muted")}>{t("ob.phone.title")}</span>
            <div
                className={cn(
                    "relative flex h-[520px] w-[262px] flex-col overflow-hidden rounded-[40px] border-[7px] bg-[#F6F5F1] text-[#121212]",
                    onStage ? "border-[#2A2A2A] shadow-[0_40px_80px_-30px_rgba(0,0,0,0.9),0_0_0_1px_rgba(255,255,255,0.08)]" : "border-[#121212] shadow-[0_30px_60px_-30px_rgba(18,18,18,0.45)]",
                )}
            >
                <div className="mx-auto mt-2 h-5 w-24 rounded-full bg-[#121212]" aria-hidden="true" />
                {banner && (
                    <div
                        className="mx-3 mt-3 flex items-center gap-2 rounded-xl bg-[#121212] px-3 py-2 text-[11px] font-semibold text-[#EFFF00] animate-in fade-in slide-in-from-top-1"
                        dir={dir}
                        data-testid="ob-phone-banner"
                    >
                        <Truck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span className="text-left">{banner}</span>
                    </div>
                )}
                {!first ? (
                    <div className="grid flex-1 place-items-center px-6 text-center text-xs text-[#121212]/60">{t("ob.phone.noProduct")}</div>
                ) : delivery ? (
                    <div className="flex flex-1 flex-col gap-2 p-3" data-testid="ob-phone-cart">
                        <div className="flex items-center gap-2 text-sm font-bold">
                            <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                            {t("ob.phone.cart")}
                        </div>
                        {products.slice(0, 2).map((p) => (
                            <div key={p.id} className="flex items-center gap-2 rounded-2xl bg-white p-2">
                                <ProductThumb src={p.image} size={44} />
                                <span className="min-w-0 flex-1 truncate text-xs font-semibold" dir="auto">
                                    {p.name}
                                </span>
                                <span className="text-xs font-bold tabular-nums">{formatIQD(p.price)}</span>
                            </div>
                        ))}
                        <div className="mt-auto flex flex-col gap-1.5 rounded-2xl bg-white p-3 text-xs">
                            <div className="flex items-center justify-between">
                                <span className="text-[#121212]/60">{t("ob.phone.delivery")}</span>
                                <span className="flex items-center gap-1.5 font-bold tabular-nums">
                                    {fee < deliveryFee && <s className="font-normal text-[#121212]/40">{formatIQD(deliveryFee)}</s>}
                                    <span className={cn(fee === 0 && "rounded-md bg-[#EFFF00] px-1.5")} data-testid="ob-phone-fee">
                                        {fee === 0 ? t("ob.phone.free") : formatIQD(fee)}
                                    </span>
                                </span>
                            </div>
                            <div className="flex items-center justify-between border-t border-[#121212]/10 pt-1.5 text-sm font-bold">
                                <span>{t("ob.phone.total")}</span>
                                <span className="tabular-nums">{formatIQD(subtotal + fee)}</span>
                            </div>
                            {!conditionMet && (
                                <span className="text-[10px] text-[#121212]/50" dir={dir}>
                                    {t("ob.phone.notMet")}
                                </span>
                            )}
                        </div>
                    </div>
                ) : (
                    <div className="flex flex-1 flex-col gap-2 p-3" data-testid="ob-phone-product">
                        <div className="relative overflow-hidden rounded-3xl bg-white">
                            {first.image ? (
                                <img src={first.image} alt="" className="h-[190px] w-full object-cover" />
                            ) : (
                                <span className="grid h-[190px] w-full place-items-center text-[#121212]/30" aria-hidden="true">
                                    <Package className="h-8 w-8" />
                                </span>
                            )}
                            {firstPrice < first.price && (
                                <span className="absolute left-2 top-2 rounded-full bg-[#EFFF00] px-2 py-0.5 text-[11px] font-black tabular-nums">
                                    -{Math.round(((first.price - firstPrice) / first.price) * 100)}%
                                </span>
                            )}
                        </div>
                        <span className="truncate text-sm font-bold" dir="auto">
                            {first.name}
                        </span>
                        <div className="flex items-baseline gap-2">
                            <span className="text-lg font-black tabular-nums" data-testid="ob-phone-price">
                                {formatIQD(firstPrice)}
                            </span>
                            {firstPrice < first.price && <s className="text-xs text-[#121212]/40 tabular-nums">{formatIQD(first.price)}</s>}
                        </div>
                        <span className="mt-auto grid h-11 place-items-center rounded-2xl bg-[#121212] text-sm font-bold text-white">{t("ob.phone.order")}</span>
                    </div>
                )}
            </div>
        </div>
    );
}
