"use client";

import { useMemo } from "react";
import { TriangleAlert } from "lucide-react";
import { governorateFees, feesAtAGlance } from "@/components/settings/delivery-fees-summary";
import { useStoreShipping } from "@/hooks/use-store-shipping";
import { usePlanLimitsList } from "@/hooks/use-billing";
import { useLanguage } from "@/hooks/use-language";
import { usePermission } from "@/hooks/use-permission";
import { useProductsCrud } from "@/hooks/use-products-crud";
import { useTenant } from "@/hooks/use-tenant";
import type { OfferDraft } from "@/lib/offers/builder-model";
import { commissionOk, dealFigures, sameOnEveryOrder, type Commission } from "@/lib/offers/offer-codes";
import { storePrice } from "@/lib/offers/offers-view";
import { PERMISSIONS } from "@/lib/permissions";
import { cn } from "@/lib/utils";
import { WINE } from "../offers-subpage";
import { MoneyFigure } from "../results/money-figure";

interface Props {
    /** The offer the code opens; null = it only counts. */
    offer: OfferDraft | null;
    /** What its creator earns; null = the code is nobody's. */
    commission: Commission | null;
    /** The product its link opens; without one, the shop's middle price. */
    productId?: string | null;
}

/** One order's figures under a coupon: what the shopper saves, what the
 *  creator gets and what stays with the shop. */
export function DealFigures({ offer, commission, productId = null }: Props) {
    const { t } = useLanguage();
    const { can } = usePermission();
    const { products, pending } = useProductsCrud();
    const plans = usePlanLimitsList();
    const tenant = useTenant();
    const shipping = useStoreShipping();
    const priced = useMemo(
        () => products.filter((p) => (productId ? p.id === productId : !p.is_archived && !p.is_supply && p.status === "active")).map((p) => ({ price: storePrice(p), cost: p.cost ?? 0 })),
        [products, productId],
    );

    // Who may see what a product costs: public.can_see_product_cost.
    const seesCost = can(PERMISSIONS.MANAGE_PRODUCTS) || can(PERMISSIONS.VIEW_FINANCIALS);
    if (!seesCost || (!offer && !commission) || (offer && !sameOnEveryOrder(offer)) || (commission && !commissionOk(commission))) return null;
    // No figure at all is better than one that leaves a cost out.
    if (pending || !plans.data || !tenant.data || shipping.data === undefined) return null;

    const perOrder = plans.data.find((pl) => pl.plan === tenant.data?.plan)?.order_price_iqd ?? 0;
    const fees = feesAtAGlance(governorateFees(shipping.data));
    const figures = dealFigures(priced, offer, commission, perOrder, Math.max(fees.baghdad, fees.otherMax));
    if (!figures)
        return (
            <p className="text-left text-xs text-muted" dir="auto">
                {t("offers.pt.n.noCost")}
            </p>
        );

    return (
        <div className="flex flex-col gap-3 rounded-[20px] border border-[var(--card-border)] bg-[var(--card-bg)] p-4" data-testid="offer-deal-figures">
            <span className="text-left text-xs font-semibold text-muted" dir="auto">
                {t("offers.pt.n.on", { v: figures.price.toLocaleString("en-US") })}
            </span>
            <dl className="grid grid-cols-2 gap-3">
                <div className="flex flex-col gap-1">
                    <dt className="text-left text-xs font-semibold text-muted">{t("offers.pt.n.shopperSaves")}</dt>
                    <dd>
                        <MoneyFigure amount={figures.shopperSaves} className="text-xl font-black" />
                    </dd>
                </div>
                {commission && (
                    <div className="flex flex-col gap-1">
                        <dt className="text-left text-xs font-semibold text-muted">{t("offers.pt.n.partnerGets")}</dt>
                        <dd>
                            <MoneyFigure amount={figures.partnerGets} className="text-xl font-black" />
                        </dd>
                    </div>
                )}
                <div className={cn("col-span-2 flex flex-col gap-2 rounded-2xl p-4", figures.kept < 0 ? "bg-[#E5243B]/10" : WINE)}>
                    <dt className="text-left text-sm font-bold">{t("offers.pt.n.kept")}</dt>
                    <dd>
                        <MoneyFigure amount={figures.kept} className="text-[30px] font-black leading-none" />
                    </dd>
                </div>
            </dl>
            {figures.kept < 0 && (
                <p className="flex items-start gap-2 text-left text-xs font-semibold text-[#C81E32] dark:text-[#F87171]" role="alert">
                    <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {t(commission ? "offers.pt.n.loses" : "offers.cd.n.loses")}
                </p>
            )}
        </div>
    );
}
