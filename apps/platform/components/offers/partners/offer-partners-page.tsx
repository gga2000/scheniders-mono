"use client";

import { useMemo, useState } from "react";
import { HandCoins, Lock, Plus, ShoppingBag, Truck, Wallet } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useLanguage } from "@/hooks/use-language";
import { useBuilderOffers } from "@/hooks/use-offer-builder";
import { useOfferCodes, usePartnerBalances, usePartners } from "@/hooks/use-offer-codes";
import { usePermission } from "@/hooks/use-permission";
import { useStorefrontUrl } from "@/hooks/use-storefront-url";
import { useTenant } from "@/hooks/use-tenant";
import { partnerTotals, sortPartners, type Balance, type Partner } from "@/lib/offers/offer-codes";
import { PERMISSIONS } from "@/lib/permissions";
import { EmptyCard, FigureTile, LoadFailed, OffersSubpage, PageSkeleton, SOLID_BTN } from "../offers-subpage";
import { CodeDialog } from "../codes/code-dialog";
import { MoneyFigure } from "../results/money-figure";
import { PartnerCard } from "./partner-card";
import { PartnerDialog } from "./partner-dialog";
import { PaymentDialog } from "./payment-dialog";
import { StatementDrawer } from "./statement-drawer";

type Open = { what: "new" } | { what: "edit" | "pay" | "statement" | "code"; id: string } | null;

/**
 * Creators and partners («صنّاع المحتوى», /offers/partners): what each one
 * brought, earned on delivered orders, was paid, and is still owed. Opens
 * only for members who may see the shop's money.
 */
export function OfferPartnersPage() {
    const { t } = useLanguage();
    const { tenantId } = useAuth();
    const tenant = useTenant();
    const storeUrl = useStorefrontUrl(tenant.data?.slug ?? "", tenantId);
    const { can, isLoading } = usePermission();
    const canSee = can(PERMISSIONS.VIEW_FINANCIALS);
    const canPay = can(PERMISSIONS.EDIT_FINANCIALS);
    const canMake = canPay && can(PERMISSIONS.EDIT_PRODUCTS);
    const partners = usePartners({ enabled: canSee });
    const balances = usePartnerBalances({ enabled: canSee });
    const codes = useOfferCodes();
    const offers = useBuilderOffers();
    const [open, setOpen] = useState<Open>(null);
    const [now] = useState(() => Date.now());

    const parts = [partners, balances, codes, offers];
    const rows = useMemo(() => (partners.data && balances.data && codes.data ? sortPartners(partners.data, balances.data, codes.data) : null), [partners.data, balances.data, codes.data]);
    const total = partnerTotals(balances.data ?? []);
    const chosen: { partner: Partner; balance: Balance } | undefined = open && "id" in open ? rows?.find((r) => r.partner.id === open.id) : undefined;
    const close = () => setOpen(null);
    const newButton = canMake && (
        <button type="button" onClick={() => setOpen({ what: "new" })} disabled={!codes.data || !offers.data} className={SOLID_BTN} data-testid="offer-partner-new">
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t("offers.pt.new")}
        </button>
    );

    return (
        <OffersSubpage icon={HandCoins} title={t("offers.pt.title")} subtitle={t("offers.pt.subtitle")} actions={newButton} testId="offer-partners-page">
            {isLoading ? (
                <PageSkeleton />
            ) : !canSee ? (
                <EmptyCard icon={Lock} title={t("offers.pt.title")} hint={t("offers.pt.locked")} testId="offer-partners-locked" />
            ) : parts.some((q) => q.isError) ? (
                <LoadFailed onRetry={() => parts.forEach((q) => q.isError && void q.refetch())} />
            ) : !rows || !codes.data || !offers.data ? (
                <PageSkeleton />
            ) : rows.length === 0 ? (
                <EmptyCard icon={HandCoins} title={t("offers.pt.empty")} hint={t("offers.pt.emptyHint")} testId="offer-partners-empty">
                    {newButton}
                </EmptyCard>
            ) : (
                <>
                    <div className="grid grid-cols-2 gap-4 @[900px]:grid-cols-4">
                        <FigureTile icon={Wallet} label={t("offers.pt.f.owed")} lit testId="offer-partners-owed">
                            <MoneyFigure amount={total.owed} plain />
                        </FigureTile>
                        <FigureTile icon={Truck} label={t("offers.pt.f.waiting")} note={total.open > 0 ? t("offers.pt.nOrders", { count: total.open }) : undefined}>
                            <MoneyFigure amount={total.waiting} />
                        </FigureTile>
                        <FigureTile icon={HandCoins} label={t("offers.pt.f.paid")}>
                            <MoneyFigure amount={total.paid} />
                        </FigureTile>
                        <FigureTile icon={ShoppingBag} label={t("offers.pt.f.sales")} note={t("offers.pt.nOrders", { count: total.delivered })}>
                            <MoneyFigure amount={total.sales} />
                        </FigureTile>
                    </div>
                    <div className="flex flex-col gap-4">
                        {rows.map(({ partner, balance }) => (
                            <PartnerCard
                                key={partner.id}
                                partner={partner}
                                balance={balance}
                                codes={codes.data.filter((c) => c.partner_id === partner.id)}
                                storeUrl={storeUrl}
                                now={now}
                                canEdit={canPay}
                                canMake={canMake}
                                onPay={() => setOpen({ what: "pay", id: partner.id })}
                                onStatement={() => setOpen({ what: "statement", id: partner.id })}
                                onEdit={() => setOpen({ what: "edit", id: partner.id })}
                                onNewCode={() => setOpen({ what: "code", id: partner.id })}
                            />
                        ))}
                    </div>
                </>
            )}
            {codes.data && offers.data && (open?.what === "new" || (open?.what === "edit" && chosen)) && (
                <PartnerDialog partner={open.what === "edit" ? (chosen?.partner ?? null) : null} balance={chosen?.balance ?? null} canMake={canMake} offers={offers.data} codes={codes.data} storeUrl={storeUrl} onClose={close} />
            )}
            {codes.data && offers.data && open?.what === "code" && chosen && <CodeDialog partner={chosen.partner} offers={offers.data} codes={codes.data} storeUrl={storeUrl} onClose={close} />}
            {open?.what === "pay" && chosen && <PaymentDialog partner={chosen.partner} owed={chosen.balance.owed} onClose={close} />}
            {open?.what === "statement" && chosen && <StatementDrawer partner={chosen.partner} balance={chosen.balance} canEdit={canPay} onPay={() => setOpen({ what: "pay", id: chosen.partner.id })} onClose={close} />}
        </OffersSubpage>
    );
}
