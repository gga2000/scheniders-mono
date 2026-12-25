"use client";

import { useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Plus, Ticket } from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useLanguage } from "@/hooks/use-language";
import { useBuilderOffers } from "@/hooks/use-offer-builder";
import { useDeleteCodes, useOfferCodeFlags, useOfferCodeStats, useOfferCodes, usePartners, useSetCodesActive } from "@/hooks/use-offer-codes";
import { usePermission } from "@/hooks/use-permission";
import { useStorefrontUrl } from "@/hooks/use-storefront-url";
import { useTenant } from "@/hooks/use-tenant";
import { toast } from "@/hooks/use-toast";
import { codeLines, type CodeLine } from "@/lib/offers/offer-codes";
import { PERMISSIONS } from "@/lib/permissions";
import { EmptyCard, LoadFailed, OffersSubpage, PageSkeleton, SOLID_BTN } from "../offers-subpage";
import { CodesSummary, type CodesTotal } from "./codes-summary";
import { CodesTable } from "./codes-table";
import { MisuseStrip } from "./misuse-strip";
import { NewCodeDialog } from "./new-code-dialog";
import { OldCodes } from "./old-codes";

const TOTALS = ["orders", "delivered", "open", "returned", "cancelled", "sales", "visits"] as const;

/**
 * Codes and links («الأكواد والروابط», /offers/codes): every code that opens
 * an offer, every ad link with its own visitors and orders, batches of one-use
 * codes, and the codes that look misused.
 */
export function OfferCodesPage() {
    const { t } = useLanguage();
    const { tenantId } = useAuth();
    const tenant = useTenant();
    const storeUrl = useStorefrontUrl(tenant.data?.slug ?? "", tenantId);
    const { can } = usePermission();
    const canEdit = can(PERMISSIONS.EDIT_PRODUCTS);
    const codes = useOfferCodes();
    const stats = useOfferCodeStats();
    const flags = useOfferCodeFlags();
    const offers = useBuilderOffers();
    const partners = usePartners({ enabled: can(PERMISSIONS.VIEW_FINANCIALS) });
    const setActive = useSetCodesActive();
    const remove = useDeleteCodes();
    const [now] = useState(() => Date.now());
    const [making, setMaking] = useState(false);
    const router = useRouter();
    // «/offers/codes?offer=<id>»: the builder just made an offer that waits for a code.
    const forOffer = useSearchParams().get("offer");

    const parts = [codes, stats, offers];
    const lines = useMemo(() => (codes.data && stats.data ? codeLines(codes.data, stats.data, now) : null), [codes.data, stats.data, now]);
    const total = useMemo(() => {
        const sum: CodesTotal = { orders: 0, delivered: 0, open: 0, returned: 0, cancelled: 0, sales: 0, visits: 0 };
        for (const row of stats.data ?? []) for (const key of TOTALS) sum[key] += row[key];
        return sum;
    }, [stats.data]);

    const failed = () => toast({ title: t("offers.cd.saveFailed"), variant: "error" });
    const target = (line: CodeLine) => ({ batchId: line.first.batch_id, id: line.first.id });
    const newButton = canEdit && (
        <button type="button" onClick={() => setMaking(true)} disabled={!codes.data || !offers.data} className={SOLID_BTN} data-testid="offer-code-new">
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t("offers.cd.new")}
        </button>
    );

    return (
        <OffersSubpage icon={Ticket} title={t("offers.cd.title")} subtitle={t("offers.cd.subtitle")} actions={newButton} testId="offer-codes-page">
            {parts.some((q) => q.isError) ? (
                <LoadFailed onRetry={() => parts.forEach((q) => q.isError && void q.refetch())} />
            ) : !lines || !offers.data || !codes.data ? (
                <PageSkeleton />
            ) : lines.length === 0 ? (
                <EmptyCard icon={Ticket} title={t("offers.cd.empty")} hint={t("offers.cd.emptyHint")} testId="offer-codes-empty">
                    {newButton}
                </EmptyCard>
            ) : (
                <>
                    <CodesSummary total={total} />
                    <MisuseStrip
                        flags={flags.data ?? []}
                        codes={codes.data}
                        partners={partners.data ?? []}
                        canPause={canEdit}
                        busy={setActive.isPending}
                        onPause={(code) => setActive.mutate({ line: { batchId: null, id: code.id }, active: false }, { onSuccess: () => toast({ title: t("offers.cd.w.paused"), variant: "success" }), onError: failed })}
                    />
                    <CodesTable
                        lines={lines}
                        offers={offers.data}
                        partners={partners.data ?? []}
                        storeUrl={storeUrl}
                        now={now}
                        canEdit={canEdit}
                        busy={setActive.isPending || remove.isPending}
                        onToggle={(line, active) => setActive.mutate({ line: target(line), active }, { onError: failed })}
                        onDelete={(line) =>
                            remove.mutate(target(line), {
                                onSuccess: () => toast({ title: t("offers.cd.deleted"), variant: "success" }),
                                // 23503: an order came in with it since the page loaded.
                                onError: (error) => ("code" in error && error.code === "23503" ? toast({ title: t("offers.cd.deleteUsed"), variant: "error" }) : failed()),
                            })
                        }
                    />
                </>
            )}
            <OldCodes />
            {(making || forOffer) && codes.data && offers.data && (
                <NewCodeDialog
                    offers={offers.data}
                    codes={codes.data}
                    storeUrl={storeUrl}
                    offerId={forOffer && offers.data.some((o) => o.id === forOffer && o.access === "key") ? forOffer : null}
                    onClose={() => {
                        setMaking(false);
                        if (forOffer) router.replace("/offers/codes");
                    }}
                />
            )}
        </OffersSubpage>
    );
}
