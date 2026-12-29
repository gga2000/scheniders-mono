"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Lock, Plus, Ticket, Trash2, Truck, Percent } from "lucide-react";
import { Switch } from "@scheniders/ui/switch";
import { governorateFees, feesAtAGlance } from "@/components/settings/delivery-fees-summary";
import { useStoreShipping } from "@/hooks/use-store-shipping";
import { usePlanLimitsList } from "@/hooks/use-billing";
import { useBillingLock } from "@/hooks/use-billing-lock";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useBuilderOffers, useDeleteBuilderOffer, useProductGroups, useSaveBuilderOffer, useSetBuilderOfferActive } from "@/hooks/use-offer-builder";
import { useOfferStats } from "@/hooks/use-offers";
import { usePermission } from "@/hooks/use-permission";
import { usePlanFeatureKnown } from "@/hooks/use-plan-feature";
import { useProductsCrud } from "@/hooks/use-products-crud";
import { useTenant } from "@/hooks/use-tenant";
import { toast } from "@/hooks/use-toast";
import { PERMISSIONS } from "@/lib/permissions";
import { settingsHref } from "@/lib/settings-sections";
import {
    NEW_DISCOUNT_DRAFT,
    NEW_DRAFT,
    alreadyOffered,
    draftAsRule,
    draftFromRow,
    isConditionalPrice,
    draftProblem,
    draftProducts,
    isDeliveryReward,
    keptByProduct,
    offerState,
    type BuilderOfferRow,
    type OfferDraft,
} from "@/lib/offers/builder-model";
import { offerLine } from "@/lib/offers/builder-words";
import { offerSaveRefusal, storePrice, type OfferProduct } from "@/lib/offers/offers-view";
import { cn, formatIQD } from "@/lib/utils";
import { DeleteOfferDialog, LossDialog } from "../offer-dialogs";
import { CARD, PRIMARY_BTN, Pill, QUIET_BTN } from "../offers-ui";
import { BuilderPhone } from "./builder-phone";
import { KeptLine } from "./kept-line";
import { OfferComposer } from "./offer-composer";

/** A product the shop sells today (not archived, not a supply, live). */
const sellable = (p: OfferProduct): boolean => !p.is_archived && !p.is_supply && p.status === "active";

/**
 * The offer builder («منشئ العروض», /offers/builder): the shop's offers in
 * a list, and the one being edited as a sentence with the shopper's phone
 * beside it and what the merchant keeps under it. The store prices these
 * offers with the same engine (lib/store-offers in the storefront). The
 * Offers page (/offers) stays as it is.
 */
export function OfferBuilderPage() {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const router = useRouter();
    const { can } = usePermission();
    const canEdit = can(PERMISSIONS.EDIT_PRODUCTS);
    const tenant = useTenant();
    // Same gate as the Offers page: read only on a known "yes", lock only on a known "no".
    const offersOn = usePlanFeatureKnown("offers");
    const allowed = offersOn === true;
    const offers = useBuilderOffers({ enabled: allowed });
    const groupsQuery = useProductGroups({ enabled: allowed });
    const { products } = useProductsCrud();
    const stats = useOfferStats();
    const plans = usePlanLimitsList();
    const lock = useBillingLock();
    const shipping = useStoreShipping();
    const save = useSaveBuilderOffer();
    const setActive = useSetBuilderOfferActive();
    const remove = useDeleteBuilderOffer();

    const [draft, setDraft] = useState<OfferDraft>(NEW_DRAFT);
    // Bumped on every «عرض جديد» so a fresh offer starts again at step one.
    const [fresh, setFresh] = useState(0);
    const startNew = () => {
        setDraft(NEW_DRAFT);
        setFresh((n) => n + 1);
    };
    const [askLoss, setAskLoss] = useState<{
        row: BuilderOfferRow | null;
        active: boolean;
    } | null>(null);
    const [deleting, setDeleting] = useState<BuilderOfferRow | null>(null);
    // «/offers/builder?offer=<id>» (a coupon on the Offers page) opens that
    // offer once the list is in; later refetches never overwrite the edit.
    // «?new=discount» (the kind picked on the Offers page) starts as a discount,
    // with «&product=<id>» (a sleeping product on the Stock tab) on that product alone.
    const askedOffer = useRef<string | null | undefined>(undefined);
    useEffect(() => {
        if (askedOffer.current === undefined) {
            const params = new URLSearchParams(window.location.search);
            askedOffer.current = params.get("offer");
            if (params.get("new") === "discount") {
                const product = params.get("product");
                setDraft(product ? { ...NEW_DISCOUNT_DRAFT, scopeKind: "products", productIds: [product], minSubtotalIqd: null } : NEW_DISCOUNT_DRAFT);
            }
        }
        const id = askedOffer.current;
        if (!id || !offers.data) return;
        askedOffer.current = null;
        const row = offers.data.find((r) => r.id === id);
        if (row) setDraft(draftFromRow(row));
    }, [offers.data]);
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const id = window.setInterval(() => setNow(Date.now()), 60_000);
        return () => window.clearInterval(id);
    }, []);

    const groups = useMemo(() => groupsQuery.data ?? [], [groupsQuery.data]);
    const engineGroups = useMemo(() => groups.map((g) => ({ id: g.id, productIds: g.product_ids ?? [] })), [groups]);
    const live = useMemo(() => products.filter(sellable), [products]);
    const names = useMemo(() => new Map(products.map((p) => [p.id, p.short_name?.trim() || p.name])), [products]);
    const touched = useMemo(() => draftProducts(draft, live, groups), [draft, live, groups]);
    // Products already at another offer's price: a conditional discount
    // skips them in the cart (offerBasketDiscount), so the merchant is told.
    const skipped = useMemo(() => alreadyOffered(draft, offers.data ?? [], live, groups).length, [draft, offers.data, live, groups]);
    const priced = useMemo(
        () =>
            touched.map((p) => ({
                id: p.id,
                name: p.name,
                short_name: p.short_name,
                image_url: p.image_url,
                price: storePrice(p),
                cost: p.cost ?? null,
            })),
        [touched],
    );
    // The fee this shop's orders take now; the plan's own until the lock read answers.
    const perOrder = lock.data?.order_fee_iqd ?? plans.data?.find((pl) => pl.plan === tenant.data?.plan)?.order_price_iqd ?? 0;
    // The highest fee any governorate pays: the delivery a free-delivery
    // offer can cost the shop, so the kept line shows the worst order.
    const glance = feesAtAGlance(governorateFees(shipping.data ?? null));
    const deliveryFee = Math.max(glance.baghdad, glance.otherMax);
    const kept = useMemo(() => keptByProduct(draft, priced, perOrder, deliveryFee), [draft, priced, perOrder, deliveryFee]);
    const deliveryGiven = draft.rewardKind === "free_delivery" ? deliveryFee : draft.rewardKind === "delivery_fee" && draft.rewardValue !== null ? Math.max(0, deliveryFee - draft.rewardValue) : 0;
    const canSeeCost = stats.data?.can_see_cost ?? false;
    const kpis = useMemo<Array<{ label: string; value: string; tone: "good" | "loss" | "plain"; testId: string }>>(() => {
        const counted = kept.filter((r) => r.kept !== null);
        const worst = counted.reduce<(typeof counted)[number] | null>((w, r) => (w === null || (r.kept ?? 0) < (w.kept ?? 0) ? r : w), null);
        const saves = isDeliveryReward(draft.rewardKind) ? deliveryGiven : kept.reduce((m, r) => Math.max(m, r.before - r.after), 0);
        const list: Array<{ label: string; value: string; tone: "good" | "loss" | "plain"; testId: string }> = [];
        if (canSeeCost) {
            list.push({
                label: t("ob.kpi.kept"),
                // No product picked yet: a dash. Products without a saved cost: say so.
                value: worst && worst.kept !== null ? formatIQD(worst.kept) : kept.length === 0 ? "\u2014" : t("ob.kpi.none"),
                tone: worst && worst.kept !== null ? (worst.kept < 0 ? "loss" : "good") : "plain",
                testId: "ob-kpi-kept",
            });
        }
        list.push({ label: t("ob.kpi.saves"), value: formatIQD(saves), tone: "plain", testId: "ob-kpi-saves" });
        return list;
    }, [kept, canSeeCost, draft.rewardKind, deliveryGiven, t]);
    const problem = draftProblem(
        draft,
        priced.map((p) => p.price),
    );
    const rule = problem ? null : draftAsRule(draft);
    const line = offerLine(draft, t, names, groups, language === "ar");
    const phoneProducts = useMemo(() => {
        // A cart-side offer shows its dearest products: fewer pieces meet its amount.
        const list = isDeliveryReward(draft.rewardKind) || isConditionalPrice(draft) ? [...priced].sort((a, b) => b.price - a.price) : priced;
        return list.slice(0, 2).map((p) => ({
            id: p.id,
            name: p.short_name?.trim() || p.name,
            image: p.image_url ?? null,
            price: p.price,
        }));
    }, [priced, draft]);

    const commit = (active: boolean, confirmLoss: boolean) => {
        save.mutate(
            { draft: { ...draft, isActive: active }, name: line, confirmLoss },
            {
                onSuccess: (id) => {
                    setAskLoss(null);
                    setDraft((d) => ({ ...d, id, isActive: active }));
                    toast({ title: t(draft.access === "key" ? "ob.savedKey" : "ob.saved") });
                    // Nobody can reach this offer yet: its first code is made next.
                    if (draft.access === "key" && !draft.id) router.push(`/offers/codes?offer=${id}`);
                },
                onError: (error) => {
                    const why = offerSaveRefusal(error);
                    if (why === "below_cost" && !confirmLoss) {
                        setAskLoss({ row: null, active });
                        return;
                    }
                    setAskLoss(null);
                    toast({
                        title: why === "cost_missing" ? t("ob.costMissing") : t("ob.saveFailed"),
                        variant: "error",
                    });
                },
            },
        );
    };

    const toggle = (row: BuilderOfferRow, active: boolean, confirmLoss = false) =>
        setActive.mutate(
            { id: row.id, active, confirmLoss },
            {
                onSuccess: () => setAskLoss(null),
                onError: (error) => {
                    if (offerSaveRefusal(error) === "below_cost" && !confirmLoss) {
                        setAskLoss({ row, active });
                        return;
                    }
                    toast({
                        title: offerSaveRefusal(error) === "cost_missing" ? t("ob.costMissing") : t("ob.saveFailed"),
                        variant: "error",
                    });
                },
            },
        );

    if (offersOn === false) {
        return (
            <div className="mx-auto flex max-w-xl flex-col items-center gap-4 p-10 text-center" data-testid="ob-locked">
                <Lock className="h-8 w-8 text-muted" aria-hidden="true" />
                <p className="text-lg font-semibold">{t("ob.locked")}</p>
                <Link href={settingsHref("billing", "plans")} className={PRIMARY_BTN}>
                    {t("ob.lockedCta")}
                </Link>
            </div>
        );
    }

    const rows = offers.data ?? [];
    return (
        <div className="bidi-text flex w-full flex-col gap-5 px-6 pb-6 pt-4" data-testid="ob-page">
            <div className="flex items-center gap-10">
                <header className="flex shrink-0 items-end justify-between gap-6">
                    <div className="flex items-center gap-4">
                        <Link
                            href="/offers"
                            aria-label={t("ob.back")}
                            title={t("ob.back")}
                            className="grid h-11 w-11 shrink-0 place-items-center rounded-full border border-[var(--card-border)] bg-[var(--card-bg)] text-muted transition-colors hover:border-[var(--ink)] hover:text-foreground"
                        >
                            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                        </Link>
                        <div className="flex flex-col gap-1">
                            <h1 className="text-left text-[30px] font-black leading-tight tracking-[-0.03em]" dir={dir}>
                                {t("ob.title")}
                            </h1>
                            <p className="text-left text-sm text-muted" dir={dir}>
                                {t("ob.subtitle")}
                            </p>
                        </div>
                    </div>
                </header>

                {!canEdit && (
                    <p className="text-left text-sm text-muted" dir={dir}>
                        {t("ob.readOnly")}
                    </p>
                )}

                <div className="-mx-1 flex min-w-0 flex-1 items-stretch gap-3 overflow-x-auto px-1 pb-1" data-testid="ob-list">
                    {canEdit && (
                        <button
                            type="button"
                            onClick={startNew}
                            className={cn(
                                "flex shrink-0 items-center gap-3 rounded-[22px] border border-dashed px-4 py-3 text-left transition-colors",
                                draft.id === null ? "border-[var(--ink)] bg-[#EFFF00]/40 dark:border-[#EFFF00]" : "border-[var(--card-border)] hover:border-[var(--ink)]",
                            )}
                            data-testid="ob-new-card"
                        >
                            <span className="grid h-9 w-9 place-items-center rounded-xl bg-[var(--ink)] text-white dark:bg-[#EFFF00] dark:text-[#121212]">
                                <Plus className="h-4 w-4" aria-hidden="true" />
                            </span>
                            <span className="text-sm font-bold" dir={dir}>
                                {t("ob.new")}
                            </span>
                        </button>
                    )}
                    {offers.isError && <p className="self-center text-sm text-[#E5243B] dark:text-red-400">{t("ob.loadFailed")}</p>}
                    {offers.isSuccess && rows.length === 0 && (
                        <p className="self-center text-left text-sm text-muted" dir={dir}>
                            {t("ob.empty")}
                        </p>
                    )}
                    {rows.map((row) => {
                        const d = draftFromRow(row);
                        const state = offerState(row, now);
                        const picked = draft.id === row.id;
                        return (
                            <div
                                key={row.id}
                                className={cn(
                                    CARD,
                                    "flex w-[300px] shrink-0 cursor-pointer flex-col gap-3 p-4 transition-[border-color,transform] hover:-translate-y-px",
                                    picked && "border-[var(--ink)] dark:border-[#EFFF00]",
                                )}
                                onClick={() => setDraft(d)}
                                data-testid="ob-card"
                            >
                                <div className="flex items-start gap-3">
                                    <span
                                        className={cn(
                                            "grid h-9 w-9 shrink-0 place-items-center rounded-xl",
                                            state === "live" ? "bg-[#EFFF00] text-[#121212]" : "bg-[var(--card-border)]/60 text-muted",
                                        )}
                                    >
                                        {isDeliveryReward(d.rewardKind) ? <Truck className="h-4 w-4" aria-hidden="true" /> : <Percent className="h-4 w-4" aria-hidden="true" />}
                                    </span>
                                    <span className="line-clamp-2 min-w-0 flex-1 text-left text-sm font-semibold leading-6" dir={dir}>
                                        {offerLine(d, t, names, groups, language === "ar")}
                                    </span>
                                </div>
                                <div className="mt-auto flex items-center justify-between gap-2">
                                    <span className="flex gap-1.5">
                                        <Pill tone={state === "live" ? "ink" : "quiet"}>{t(`ob.state.${state}`)}</Pill>
                                        {row.loss_confirmed_at && <Pill tone="loss">{t("ob.state.loss")}</Pill>}
                                    </span>
                                    <span onClick={(e) => e.stopPropagation()}>
                                        <Switch checked={row.is_active} disabled={!canEdit || setActive.isPending} onCheckedChange={(on) => toggle(row, on)} aria-label={t("ob.state.live")} />
                                    </span>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>

            <div className="grid grid-cols-[minmax(0,1fr)_320px] items-start gap-6 min-[1400px]:grid-cols-[minmax(0,1fr)_360px]">
                <section className="flex min-w-0 flex-col gap-4" data-testid="ob-editor">
                    <OfferComposer
                        key={draft.id ?? `new-${fresh}`}
                        startAt={draft.id ? "review" : "first"}
                        skipped={skipped}
                        draft={draft}
                        onChange={setDraft}
                        products={live}
                        names={names}
                        groups={groups}
                        readOnly={!canEdit}
                        deliveryFee={deliveryFee}
                        review={
                            <div className="flex flex-col gap-6">
                                <div className="rounded-[22px] bg-[var(--background-soft)] p-6">
                                    <KeptLine rows={kept} canSeeCost={canSeeCost} deliveryGiven={deliveryGiven} />
                                </div>
                                {problem && (
                                    <p className="w-full text-left text-sm font-semibold text-[#B4540A] dark:text-amber-300" dir={dir} data-testid="ob-problem">
                                        {t(`ob.prob.${problem}`)}
                                    </p>
                                )}
                                {canEdit && (
                                    <div className="flex flex-wrap items-center justify-end gap-2">
                                        <button
                                            type="button"
                                            className={cn(PRIMARY_BTN, "min-w-48 justify-center")}
                                            disabled={!!problem || save.isPending}
                                            onClick={() => commit(true, false)}
                                            data-testid="ob-save"
                                        >
                                            {draft.id ? t("ob.update") : t("ob.save")}
                                        </button>
                                        {draft.id && draft.access === "key" && (
                                            <Link href={`/offers/codes?offer=${draft.id}`} className={QUIET_BTN} data-testid="ob-codes">
                                                <Ticket className="h-4 w-4" aria-hidden="true" />
                                                {t("ob.codes")}
                                            </Link>
                                        )}
                                        {!draft.id && (
                                            <button
                                                type="button"
                                                className={cn(QUIET_BTN, "justify-center")}
                                                disabled={!!problem || save.isPending}
                                                onClick={() => commit(false, false)}
                                                data-testid="ob-save-off"
                                            >
                                                {t("ob.saveOff")}
                                            </button>
                                        )}
                                        {draft.id && (
                                            <button
                                                type="button"
                                                className={cn(QUIET_BTN, "order-first me-auto justify-center text-[#E5243B] dark:text-red-400")}
                                                onClick={() => setDeleting(rows.find((r) => r.id === draft.id) ?? null)}
                                                data-testid="ob-delete"
                                            >
                                                <Trash2 className="h-4 w-4" aria-hidden="true" />
                                                {t("ob.delete")}
                                            </button>
                                        )}
                                    </div>
                                )}
                            </div>
                        }
                    />
                </section>

                <aside className="sticky top-24 flex flex-col items-center gap-4">
                    <dl className={cn(CARD, "grid w-full divide-x divide-[var(--card-border)]", kpis.length > 1 ? "grid-cols-2" : "grid-cols-1")} data-testid="ob-numbers">
                        {kpis.map((k) => (
                            <div key={k.testId} className="flex min-w-0 flex-col gap-1 px-4 py-3">
                                <dt className="text-left text-[11px] font-semibold text-muted" dir={dir}>
                                    {k.label}
                                </dt>
                                <dd
                                    className={cn(
                                        "truncate text-left font-black tabular-nums",
                                        /\d|\u2014/.test(k.value) ? "text-lg" : "py-1 text-xs font-bold text-muted",
                                        k.tone === "good" && "text-[#17803D] dark:text-[#5BD38A]",
                                        k.tone === "loss" && "text-[#E5243B] dark:text-red-400",
                                    )}
                                    title={k.value}
                                    data-testid={k.testId}
                                >
                                    {k.value}
                                </dd>
                            </div>
                        ))}
                    </dl>
                    <div
                        className="relative flex w-full justify-center overflow-hidden rounded-[28px] border border-[var(--card-border)] bg-[var(--background-soft)] px-6 pb-7 pt-5"
                        data-testid="ob-stage"
                    >
                        <div
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-0"
                            style={{ backgroundImage: "radial-gradient(rgba(30,30,30,0.08) 1px, transparent 1.2px)", backgroundSize: "18px 18px" }}
                        />
                        <div aria-hidden="true" className="pointer-events-none absolute left-1/2 top-1/2 h-72 w-72 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#EFFF00]/60 blur-[80px]" />
                        <div className="relative">
                            <BuilderPhone draft={draft} rule={rule} groups={engineGroups} products={phoneProducts} deliveryFee={deliveryFee} />
                        </div>
                    </div>
                </aside>
            </div>

            {askLoss && (
                <LossDialog
                    lossPerUnit={kept[0]?.kept !== null && kept[0]?.kept !== undefined && kept[0].kept < 0 ? -kept[0].kept : null}
                    busy={save.isPending || setActive.isPending}
                    onConfirm={() => (askLoss.row ? toggle(askLoss.row, askLoss.active, true) : commit(askLoss.active, true))}
                    onCancel={() => setAskLoss(null)}
                />
            )}
            {deleting && (
                <DeleteOfferDialog
                    title={offerLine(draftFromRow(deleting), t, names, groups, language === "ar")}
                    busy={remove.isPending}
                    onCancel={() => setDeleting(null)}
                    onConfirm={() =>
                        remove.mutate(deleting.id, {
                            onSuccess: () => {
                                setDeleting(null);
                                startNew();
                                toast({ title: t("ob.deleted") });
                            },
                            onError: () => toast({ title: t("ob.saveFailed"), variant: "error" }),
                        })
                    }
                />
            )}
        </div>
    );
}
