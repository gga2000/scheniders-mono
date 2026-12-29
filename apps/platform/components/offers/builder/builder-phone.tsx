"use client";

import { Package, Percent, ShoppingBag, Truck } from "lucide-react";
import { IRAQ_GOVERNORATES, evaluateOffers, offerBasketDiscount, type LiveOffers, type OfferCartLine, type OfferGroup, type OfferRule } from "@scheniders/shared";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { isConditionalPrice, isDeliveryReward, type OfferDraft } from "@/lib/offers/builder-model";
import { rewardWords } from "@/lib/offers/builder-words";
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
}

/** Pieces the preview cart may hold of its first product to meet the
 *  offer's condition. */
const MAX_PREVIEW_PIECES = 9;

/**
 * A sample cart of the offer's first products, one piece each, with more of
 * the first one until the offer's condition holds (when a few pieces can
 * reach it), so the preview shows the offer working.
 */
function sampleCart(products: readonly PhoneProduct[], holds: (lines: OfferCartLine[]) => boolean): OfferCartLine[] {
    const cart = products.slice(0, 2).map((p) => ({ productId: p.id, unitPrice: p.price, quantity: 1 }));
    if (cart.length === 0) return cart;
    for (let q = 1; q <= MAX_PREVIEW_PIECES; q++) {
        const next = [{ ...cart[0], quantity: q }, ...cart.slice(1)];
        if (holds(next)) return next;
    }
    return cart;
}

/**
 * The shopper's phone as the offer changes it, priced by the store's own
 * engine. A price offer with no condition shows the product card with the
 * old price struck; a delivery offer or a discount with a condition shows
 * the cart with its delivery or discount line and the offer's strip.
 */
export function BuilderPhone({ draft, rule, groups, products, deliveryFee }: Props) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const now = new Date();
    const delivery = isDeliveryReward(draft.rewardKind);
    const inCart = delivery || isConditionalPrice(draft);
    const governorate = draft.governorates[0] ?? null;
    const price = (lines: OfferCartLine[]) => (rule ? evaluateOffers([rule], groups, { lines, baseDeliveryFee: deliveryFee, governorate, now }) : null);
    const cart = sampleCart(products, (lines) => !price(lines)?.skipped.some((x) => x.reason === "condition"));
    const outcome = price(cart);
    // A discount with a condition comes off the cart as one row; the lines
    // keep their price, as the store shows them.
    const live: LiveOffers | null =
        rule &&
        (draft.access === "key"
            ? { rules: [], groups: [...groups], key: { codeId: "", code: "", partnerName: null, rule, group: null, left: null } }
            : { rules: [rule], groups: [...groups] });
    const discount = live && !delivery ? offerBasketDiscount(live, cart, governorate, now).amount : 0;
    const goods = cart.reduce((s, l) => s + l.unitPrice * l.quantity, 0);
    const fee = outcome?.deliveryFee ?? deliveryFee;
    const conditionMet = !outcome?.skipped.some((x) => x.reason === "condition");
    const first = products[0];
    const firstPrice = outcome?.lines[0]?.unitPrice ?? first?.price ?? 0;

    const reward = rewardWords(draft, t);
    const govNames = draft.governorates
        .map((c) => IRAQ_GOVERNORATES.find((g) => g.code === c))
        .flatMap((g) => (g ? [language === "ar" ? g.name : g.name_en] : []))
        .slice(0, 2)
        .join("، ");
    // An amount never breaks away from its «د.ع» in the narrow banner.
    const iqd = (v: number) => formatIQD(v).replace(/ /g, "\u00A0");
    const byCode = draft.access === "key" && (draft.rewardValue !== null || draft.rewardKind === "free_delivery");
    const banner = byCode
        ? t("ob.phone.byCode", { reward })
        : draft.rewardKind === "free_delivery"
            ? draft.minSubtotalIqd
                ? t("ob.phone.banner", { amount: iqd(draft.minSubtotalIqd) })
                : t("ob.phone.bannerAll")
            : draft.rewardKind === "delivery_fee" && draft.rewardValue !== null
              ? draft.minSubtotalIqd
                  ? t("ob.phone.bannerFee", { fee: iqd(draft.rewardValue), amount: iqd(draft.minSubtotalIqd) })
                  : t("ob.phone.bannerFeeAll", { fee: iqd(draft.rewardValue) })
              : !inCart || draft.rewardValue === null
                ? null
                : draft.minSubtotalIqd
                  ? t("ob.phone.offAmount", { reward, amount: iqd(draft.minSubtotalIqd) })
                  : draft.minPieces && draft.minPieces > 1
                    ? t("ob.phone.offPieces", { reward, n: draft.minPieces })
                    : t("ob.phone.offGovs", { reward, names: govNames });

    return (
        <div className="flex flex-col items-center gap-3" data-testid="ob-phone">
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">{t("ob.phone.title")}</span>
            {/* The shop as a shopper sees it: light in dark mode too. */}
            <div className="light relative flex h-[520px] w-[262px] flex-col overflow-hidden rounded-[40px] border-[7px] border-[#121212] bg-[#F6F5F1] text-[#121212] shadow-[0_30px_60px_-30px_rgba(18,18,18,0.45)]">
                <div className="mx-auto mt-2 h-5 w-24 rounded-full bg-[#121212]" aria-hidden="true" />
                {banner && (
                    <div
                        className="mx-3 mt-3 flex items-center gap-2 rounded-xl bg-[#121212] px-3 py-2 text-[11px] font-semibold text-[#EFFF00] animate-in fade-in slide-in-from-top-1"
                        dir={dir}
                        data-testid="ob-phone-banner"
                    >
                        {delivery ? <Truck className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /> : <Percent className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />}
                        <span className="text-balance text-left leading-4">{banner}</span>
                    </div>
                )}
                {!first ? (
                    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center text-xs text-[#121212]/60">
                        <span className="grid h-12 w-12 place-items-center rounded-2xl border-2 border-dashed border-[#121212]/15" aria-hidden="true">
                            <Package className="h-5 w-5" />
                        </span>
                        <span dir={dir}>{t("ob.phone.noProduct")}</span>
                    </div>
                ) : inCart ? (
                    <div className="flex flex-1 flex-col gap-2 p-3" data-testid="ob-phone-cart">
                        <div className="flex items-center gap-2 text-sm font-bold">
                            <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                            {t("ob.phone.cart")}
                        </div>
                        {products.slice(0, 2).map((p, i) => (
                            <div key={p.id} className="flex items-center gap-2 rounded-2xl bg-white p-2">
                                <ProductThumb src={p.image} size={44} />
                                <span className="min-w-0 flex-1 truncate text-left text-xs font-semibold" dir="auto">
                                    {p.name}
                                </span>
                                {(cart[i]?.quantity ?? 1) > 1 && <span className="rounded-md bg-[#121212]/5 px-1.5 text-[10px] font-bold tabular-nums">×{cart[i]?.quantity}</span>}
                                <span className="text-xs font-bold tabular-nums">{formatIQD(p.price)}</span>
                            </div>
                        ))}
                        <div className="mt-auto flex flex-col gap-1.5 rounded-2xl bg-white p-3 text-xs">
                            {discount > 0 && (
                                <div className="flex items-center justify-between" data-testid="ob-phone-discount">
                                    <span className="text-[#121212]/60">{t("ob.phone.discount")}</span>
                                    <span className="rounded-md bg-[#EFFF00] px-1.5 font-bold tabular-nums">−{formatIQD(discount)}</span>
                                </div>
                            )}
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
                                <span className="tabular-nums">{formatIQD(goods - discount + fee)}</span>
                            </div>
                            {!conditionMet && (
                                <span className="text-left text-[10px] text-[#121212]/50" dir={dir}>
                                    {t("ob.phone.notMet")}
                                </span>
                            )}
                        </div>
                        <span className="grid h-11 shrink-0 place-items-center rounded-2xl bg-[#121212] text-sm font-bold text-white" dir={dir}>
                            {t("ob.phone.checkout")}
                        </span>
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
                        <span className="truncate text-left text-sm font-bold" dir="auto">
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
