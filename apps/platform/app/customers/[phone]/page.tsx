"use client";

import { use, useState, useEffect, Suspense } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { ArrowLeft, Download } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { usePermission } from "@/hooks/use-permission";
import { PERMISSIONS } from "@/lib/permissions";
import { orderUnitCount } from "@/lib/merge-order-items";
import { useAuth } from "@/components/auth/auth-provider";
import { formatIQD } from "@/lib/utils";
import { orderReceipt } from "@/lib/order-money";
import { getOrderStatusLabel, orderStatusTone } from "@/lib/order-status-labels";
import { isBlockedCustomer, showsTrustScore } from "@/lib/customer-reliability";
import { formatBaghdadDate, formatPhoneDisplay } from "@/lib/customer-format";
import { toast } from "@/hooks/use-toast";
import { useOrderCrud } from "@/hooks/use-order-crud";
import { useTrustScoreHistory } from "@/hooks/use-customer-trust";
import { useCustomerProfile } from "@/hooks/use-customer-profile";
import { useCustomerStore } from "@/store/use-customer-store";
import { HeroIdentityBanner } from "@/components/customers/detail/hero-identity-banner";
import { CustomerValueRiskBanner } from "@/components/customers/detail/value-risk-banner";
import { AcquiredViaCard } from "@/components/customers/detail/acquired-via-card";
import { ShieldProfileCard } from "@/components/customers/detail/shield-profile-card";
import { TrustHistoryCard } from "@/components/customers/detail/trust-history-card";
import { BehavioralPatternsCard, PATTERNS_FROM_ORDERS } from "@/components/customers/detail/behavioral-patterns-card";
import { DossierNotesCard } from "@/components/customers/detail/dossier-notes-card";
import { RatingsCard } from "@/components/customers/detail/ratings-card";
import { ScoreBreakdownModal } from "@/components/customers/modals/score-breakdown-modal";
import { CommunityRatingModal } from "@/components/customers/modals/community-rating-modal";
import { LinkCustomersModal } from "@/components/customers/modals/link-customers-modal";
import { LinkedPeopleSection } from "@/components/customers/detail/linked-people-section";
import { IdentityTimeline } from "@/components/customers/detail/identity-timeline";
import { AddNoteModal } from "@/components/customers/modals/add-note-modal";
import { ContactSupportButton } from "@/components/support/contact-support-button";
import { PlanLockedTile } from "@/components/plans/plan-gate";
import { usePlanFeature } from "@/hooks/use-plan-feature";

const CreateOrderModal = dynamic(() => import("@/components/orders/create-order-modal").then((m) => m.CreateOrderModal), { ssr: false });

function OrderStatusBadge({ status, isReturn }: { status: string; isReturn: boolean }) {
    const { language } = useLanguage();
    return (
        <span className={`${orderStatusTone(status)} px-2.5 py-1 rounded-full text-xs font-bold whitespace-nowrap`}>
            {getOrderStatusLabel(status, language, isReturn)}
        </span>
    );
}

const HISTORY_ROWS = 20;

function CustomerProfileContent({ phone }: { phone: string }) {
    const { t, language } = useLanguage();
    const insights = usePlanFeature("customers.insights");
    const { can } = usePermission();
    const canExport = can(PERMISSIONS.EXPORT_CUSTOMERS);
    const canEdit = can(PERMISSIONS.EDIT_CUSTOMERS);
    const { tenantId } = useAuth();
    const router = useRouter();
    const store = useCustomerStore();
    const { createOrder } = useOrderCrud();
    // Opened from the list's drawer: step back (the list keeps its scroll and no
    // history entry is stacked). Opened from anywhere else: go to the list with
    // the filters it last had.
    // A different profile (a linked customer, a Finances link) was not opened by
    // the list, so the mark from an earlier one no longer applies.
    const { profileFromList, setProfileFromList } = store;
    useEffect(() => {
        if (profileFromList && profileFromList !== phone) setProfileFromList(null);
    }, [phone, profileFromList, setProfileFromList]);
    const goBackToList = () => {
        if (store.profileFromList === phone) {
            store.setProfileFromList(null);
            router.back();
            return;
        }
        router.push(store.lastListQuery ? `/customers?${store.lastListQuery}` : "/customers");
    };
    const [creatingOrder, setCreatingOrder] = useState(false);

    const { data: profile, isLoading, isError, refetch, isRefetching } = useCustomerProfile(phone);
    const { data: historyData } = useTrustScoreHistory(profile?.phone);

    if (isError) {
        return (
            <div className="bidi-text min-h-screen flex flex-col items-center justify-center gap-4 p-6 text-center">
                <p dir="auto" className="text-sm text-muted-foreground">{t("customers.profile.loadFailed")}</p>
                <button
                    onClick={() => refetch()}
                    disabled={isRefetching}
                    className="px-5 py-2.5 rounded-full bg-foreground text-background text-xs font-bold disabled:opacity-50"
                >
                    {t("customers.profile.retry")}
                </button>
                <ContactSupportButton
                    errorCode="customers.profile.loadFailed"
                    errorMessage={t("customers.profile.loadFailed")}
                />
            </div>
        );
    }

    if (isLoading || !profile) {
        return (
            <div className="bidi-text min-h-screen flex items-center justify-center">
                <div className="w-8 h-8 border-2 border-foreground/20 border-t-foreground rounded-full animate-spin" />
            </div>
        );
    }

    const displayName = profile.name ?? formatPhoneDisplay(profile.phone);
    // One rule for "blocked" on the hero, the score breakdown and the new-order action.
    const block = {
        is_blacklisted: profile.isBlacklisted,
        risk_level: profile.reliability?.risk_level ?? null,
        trust_tier: profile.trustTier,
    };
    const blocked = isBlockedCustomer(block);
    // The hero's rule for showing a score; the Trust history chart follows it, so an unrated customer shows no monthly scores either.
    const scored = showsTrustScore(block);
    // Too few orders for buying patterns: the snapshot is at most a one-line strip (and an unscored
    // Trust factors card is one too), so each takes the full width instead of a half-empty column.
    const fewOrders = profile.orders.length < PATTERNS_FROM_ORDERS;

    return (
        <div className="bidi-text customers-page customer-profile relative min-h-screen px-6 max-md:px-4 md:px-8 pt-4 max-md:pt-1 pb-10 space-y-4">
            {/* Back (a phone has it in its top bar), and the JSON export */}
            <div className="flex items-center justify-between gap-4 max-md:justify-end">
                <motion.button
                    initial={{ opacity: 0, x: -10 }}
                    animate={{ opacity: 1, x: 0 }}
                    onClick={goBackToList}
                    className="flex items-center gap-2 h-10 text-muted-foreground hover:text-foreground transition-colors max-md:hidden"
                >
                    <ArrowLeft className="w-4 h-4" />
                    <span className="text-sm font-medium">{t("customers.title")}</span>
                </motion.button>

                {/* Lazy-loads customer-data-export to keep this route's bundle lean. */}
                {canExport && (
                    <button
                        onClick={async () => {
                            if (!tenantId) return;
                            try {
                                const { customerDataExport } = await import("@/lib/customer-data-export");
                                await customerDataExport.downloadAsJSON(tenantId, phone);
                            } catch {
                                toast({ variant: "error", title: t("customers.export.failed") });
                            }
                        }}
                        title={t("customers.profile.exportJsonHint")}
                        className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl text-sm font-medium bg-background border border-(--card-border) text-muted-foreground hover:text-foreground hover:bg-muted transition-colors"
                    >
                        <Download className="w-3.5 h-3.5" />
                        {t("customers.profile.exportJson")}
                    </button>
                )}
            </div>

            <HeroIdentityBanner
                name={displayName}
                phone={profile.phone}
                city={profile.city}
                governorate={profile.governorate}
                tier={profile.trustTier}
                valueTier={profile.reliability ? profile.reliability.value_tier : null}
                riskLevel={profile.reliability ? profile.reliability.risk_level : null}
                trustScore={profile.trustScore}
                totalOrders={profile.totalOrders}
                isBlacklisted={profile.isBlacklisted}
                tags={profile.tags}
                firstOrderDate={profile.firstOrderDate}
                showAxes={!profile.reliability || profile.reliability.total_orders === 0}
                onNewOrder={blocked ? undefined : () => setCreatingOrder(true)}
            />

            {/* Value + risk, the order numbers and the last outcomes: the one place these figures live */}
            {insights.allowed && profile.reliability && (
                <CustomerValueRiskBanner
                    reliability={profile.reliability}
                    successRate={profile.deliverySuccessRate}
                    orders={profile.orders}
                />
            )}

            {insights.allowed && <AcquiredViaCard phone={profile.phone} lifetimeValue={profile.totalSpent} />}

            {/* Shield: what other stores saw with this number (counts only, no store names) */}
            <ShieldProfileCard phone={profile.phone} />

            {/* Order history: what staff open a profile for, in the first screen */}
            <section className="bg-(--card-bg) rounded-2xl px-6 pt-5 pb-3 border border-(--card-border) shadow-[0_1px_3px_rgba(0,0,0,0.04)]">
                <div className="flex items-baseline justify-between gap-4 mb-2">
                    <h3 className="font-headline font-extrabold text-lg text-foreground">
                        {t("customers.profile.orderHistory")}
                    </h3>
                    {profile.orders.length > HISTORY_ROWS && (
                        <Link
                            href={`/orders?search=0${profile.phone}`}
                            className="text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors"
                        >
                            <span dir="auto">{t("customers.profile.viewAll", { count: profile.totalOrders.toLocaleString("en-US") })}</span>
                        </Link>
                    )}
                </div>

                <table className="w-full text-left">
                    <thead>
                        <tr className="text-muted-foreground text-xs font-semibold border-b border-(--card-border)">
                            <th className="py-2.5 px-3 font-semibold">{t("customers.profile.col.order")}</th>
                            <th className="py-2.5 px-3 font-semibold">{t("customers.profile.col.date")}</th>
                            <th className="py-2.5 px-3 font-semibold">{t("customers.profile.col.items")}</th>
                            <th className="py-2.5 px-3 font-semibold text-right">{t("customers.profile.col.amount")}</th>
                            <th className="py-2.5 px-3 font-semibold">{t("customers.profile.col.status")}</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-(--card-border)">
                        {profile.orders.length === 0 ? (
                            <tr data-testid="customer-history-empty">
                                <td colSpan={5} className="py-8 text-center text-muted-foreground text-sm">
                                    {t("customers.orders.noOrders")}
                                </td>
                            </tr>
                        ) : (
                            profile.orders.slice(0, HISTORY_ROWS).map((order) => {
                                // Units, the same count the drawer prints for this order.
                                const unitCount = orderUnitCount(Array.isArray(order.items) ? order.items : null);
                                const href = `/orders?search=${encodeURIComponent(order.order_id)}`;
                                return (
                                    // The whole row opens the order; the order number is a real link for a new tab.
                                    <tr
                                        key={order.id}
                                        data-testid="customer-history-row"
                                        onClick={() => router.push(href)}
                                        className="cursor-pointer hover:bg-muted/20 transition-colors"
                                    >
                                        <td className="py-2.5 px-3 font-mono font-semibold text-sm tabular-nums text-foreground">
                                            <Link
                                                href={href}
                                                onClick={(e) => e.stopPropagation()}
                                                aria-label={`${t("customers.profile.viewOrder")} #${order.order_id}`}
                                                className="hover:underline underline-offset-2"
                                            >
                                                #{order.order_id}
                                            </Link>
                                        </td>
                                        {/* <bdi>: an Arabic date or count ("22 آب 2026", "1 منتج") reads as one right-to-left run inside the LTR table. */}
                                        <td className="py-2.5 px-3 text-muted-foreground text-[13px] tabular-nums whitespace-nowrap">
                                            <bdi>{formatBaghdadDate(order.created_at, language)}</bdi>
                                        </td>
                                        <td className="py-2.5 px-3 text-muted-foreground text-[13px] whitespace-nowrap">
                                            {unitCount === null ? "—" : <bdi>{`${unitCount} ${t(unitCount === 1 ? "customers.dialog.item" : "customers.dialog.items")}`}</bdi>}
                                        </td>
                                        {/* The same total as the drawer's receipt: items less discount, plus delivery. */}
                                        <td className="py-2.5 px-3 font-mono font-semibold text-sm tabular-nums text-foreground text-right whitespace-nowrap">
                                            {formatIQD(orderReceipt(order).total)}
                                        </td>
                                        <td className="py-2.5 px-3">
                                            <OrderStatusBadge status={order.status} isReturn={!!order.is_return} />
                                        </td>
                                    </tr>
                                );
                            })
                        )}
                    </tbody>
                </table>
            </section>

            {/* Trust trend, buying patterns, notes */}
            <div className="grid grid-cols-12 gap-4">
                {/* Start keeps the order history, notes, ratings and links; the value and risk,
                    the trust trend, the buying patterns, where they came from and the identity
                    timeline are Team's customer insights, behind one card. */}
                {!insights.allowed ? (
                    <div className="col-span-12">
                        <PlanLockedTile feature="customers.insights" sample="customer" title={t("gate.name.customers.insights")} className="min-h-[160px]" />
                    </div>
                ) : (
                    <>
                        <div className={fewOrders ? "col-span-12" : "col-span-12 xl:col-span-7"}>
                            <TrustHistoryCard data={historyData || []} phone={profile.phone} score={profile.trustScore} blocked={blocked} scored={scored} />
                        </div>
                        {/* empty:hidden: a snapshot with nothing beyond the hero's place line renders nothing, and leaves no gap. */}
                        <div className={fewOrders ? "col-span-12 empty:hidden" : "col-span-12 xl:col-span-5"}>
                            <BehavioralPatternsCard orders={profile.orders} phone={profile.phone} />
                        </div>
                    </>
                )}
                <div className="col-span-12">
                    <DossierNotesCard
                        notes={profile.notes}
                        onAddNote={canEdit ? () => store.setAddNoteModalOpen(true) : undefined}
                    />
                </div>

                {/* Ratings and links are full-width strips (one line each while empty) and the identity
                    timeline runs the full width in two columns, so no short column sits beside a tall one. */}
                <div className="col-span-12">
                    <RatingsCard ratings={profile.ratings} />
                </div>
                <div className="col-span-12">
                    <LinkedPeopleSection phone={profile.phone} />
                </div>
                {insights.allowed && (
                    <div className="col-span-12">
                        <IdentityTimeline phone={profile.phone} />
                    </div>
                )}
            </div>

            {creatingOrder && (
                <CreateOrderModal
                    open
                    onClose={() => setCreatingOrder(false)}
                    onCreate={createOrder}
                    initialData={{
                        customer_name: profile.name ?? undefined,
                        phone: `0${profile.phone}`,
                        secondary_phone: profile.secondaryPhone ?? undefined,
                        city: profile.city ?? undefined,
                        governorate_code: profile.governorate ?? undefined,
                        address_details: profile.addressDetails ?? undefined,
                    }}
                />
            )}

            {/* Modals */}
            <ScoreBreakdownModal score={profile.trustScore} blocked={blocked} scored={scored} />
            <CommunityRatingModal />
            <LinkCustomersModal />
            <AddNoteModal phone={profile.phone} />
        </div>
    );
}

export default function CustomerProfilePage({ params }: { params: Promise<{ phone: string }> }) {
    const { phone } = use(params);

    return (
        <Suspense fallback={
            <div className="bidi-text min-h-screen flex items-center justify-center">
                <div className="w-8 h-8 border-2 border-foreground/20 border-t-foreground rounded-full animate-spin" />
            </div>
        }>
            <CustomerProfileContent phone={decodeURIComponent(phone)} />
        </Suspense>
    );
}
