"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarDays, ChartNoAxesColumn, Clock, FlaskConical, Gift, HandCoins, Layers, Lock, PhoneCall, Plus, RotateCcw, ShoppingBag, ShoppingCart, Sparkles, Ticket, TrendingUp, Undo2, Users } from "lucide-react";
import { Switch } from "@scheniders/ui/switch";
import { useCategoriesQuery } from "@/hooks/use-categories-query";
import { useLanguage } from "@/hooks/use-language";
import { useBuilderOfferOrders, useBuilderOffers, useProductGroups } from "@/hooks/use-offer-builder";
import {
    useDeleteOffer,
    useDismissSuggestion,
    useDismissedSuggestions,
    useOfferBumps,
    useOfferDeals,
    useOfferInsights,
    useOfferSettings,
    useOfferTiers,
    useOfferStats,
    useSaveOfferSettings,
    useSetOfferActive,
} from "@/hooks/use-offers";
import { usePermission } from "@/hooks/use-permission";
import { usePlayApp } from "@/hooks/use-play-app";
import { usePriceTests } from "@/hooks/use-price-tests";
import { useProductsCrud } from "@/hooks/use-products-crud";
import { usePlanFeatureKnown } from "@/hooks/use-plan-feature";
import { toast } from "@/hooks/use-toast";
import { PERMISSIONS } from "@/lib/permissions";
import { settingsHref } from "@/lib/settings-sections";
import {
    EMPTY_STATS,
    addOnPrice,
    groupBumps,
    hiddenReason,
    isLosing,
    lossPerUnit,
    offerNumbers,
    offerSaveRefusal,
    placementNumbers,
    returnRate,
    shopNumbers,
    storePrice,
    takeRate,
    type BumpGroup,
    type DealRow,
    type OfferProduct,
} from "@/lib/offers/offers-view";
import { draftFromRow, offerState, offerStep, type BuilderOfferRow } from "@/lib/offers/builder-model";
import { scheduleOf, shortDay, type Schedule } from "@/lib/offers/offer-dates";
import { addOnFromSearch } from "@/lib/offers/add-on-link";
import { EMPTY_INSIGHTS, buildSuggestions } from "@/lib/offers/offer-suggestions";
import { type TierRow } from "@/lib/offers/quantity-ladder";
import { cn, formatIQD } from "@/lib/utils";
import { BuilderOfferTile } from "./builder-offer-tile";
import { NewOfferDialog, type NewOfferKind } from "./new-offer-dialog";
import { OfferCard, type OfferCardFact, type OfferCardNote } from "./offer-card";
import { DeleteOfferDialog, LossDialog } from "./offer-dialogs";
import { OfferEditor, type EditorTarget, type OfferType } from "./offer-editor";
import { OfferIdeas } from "./offer-ideas";
import { CARD, PRIMARY_BTN, Pill, QUIET_BTN } from "./offers-ui";
import { QuantityCard } from "./quantity-card";
import { QuantityEditor } from "./quantity-editor";

/** How many trigger names a card lists before «+3 غيرهم». */
const TRIGGER_NAMES = 3;

/** Days left from which a running offer's card says how many remain. */
const DAYS_LEFT_PILL = 3;

/** Each product with a ladder (a row for 2+ pieces), with all its rows: a
 *  one-piece row sets the price the ladder steps down from. */
function laddersOf(rows: readonly TierRow[]): Array<{ productId: string; rows: TierRow[] }> {
    const by = new Map<string, TierRow[]>();
    for (const r of rows) {
        const list = by.get(r.product_id) ?? [];
        list.push(r);
        by.set(r.product_id, list);
    }
    return [...by.entries()].filter(([, list]) => list.some((r) => r.min_quantity >= 2)).map(([productId, list]) => ({ productId, rows: list }));
}

type Toggle = { source: "deal" | "bump"; ids: string[]; active: boolean; loss: number | null };

/**
 * Offers («العروض»): every offer of the shop under the step where the
 * shopper meets it (the order form, after the order, the confirmation
 * call), with the last 30 days' numbers, a switch to pause them all, and
 * the editor. Offers belong to the 25,000 plans and up; the 9,000 plan sees
 * what it would get. Members read; products.edit changes.
 */
export function OffersPage() {
    const { t, language } = useLanguage();
    const { can } = usePermission();
    const canEdit = can(PERMISSIONS.EDIT_PRODUCTS);
    // A price test's results show profit, so the way in is for those who see it.
    const canSeeMoney = can(PERMISSIONS.VIEW_FINANCIALS);
    const priceTests = usePriceTests({ enabled: canSeeMoney });
    const inPlayApp = usePlayApp();

    const deals = useOfferDeals();
    const bumps = useOfferBumps();
    const settings = useOfferSettings();
    const statsQuery = useOfferStats();
    const { products } = useProductsCrud();
    const categories = useCategoriesQuery();
    const saveSettings = useSaveOfferSettings();
    const setActive = useSetOfferActive();
    const deleteOffer = useDeleteOffer();
    const offersOn = usePlanFeatureKnown("offers");
    const tenantLoaded = offersOn === true;
    const insights = useOfferInsights({ enabled: tenantLoaded });
    const dismissed = useDismissedSuggestions({ enabled: tenantLoaded && canEdit });
    const dismiss = useDismissSuggestion();
    const tiers = useOfferTiers({ enabled: tenantLoaded });
    // Offers made in the offer builder sit in the same steps: a plain price
    // offer on the product page, a delivery offer or a discount with a
    // condition in the cart and the order form.
    const builderOffers = useBuilderOffers({ enabled: tenantLoaded });
    const productGroups = useProductGroups({ enabled: tenantLoaded });
    const builderOrders = useBuilderOfferOrders({ enabled: tenantLoaded });
    const [quantity, setQuantity] = useState<{ productId: string | null } | null>(null);
    // The cards' «يبدأ» / «باقي» / «خلص» follow the clock while the page stays open.
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const id = window.setInterval(() => setNow(Date.now()), 60_000);
        return () => window.clearInterval(id);
    }, []);

    const router = useRouter();
    // The kind picker behind «عرض جديد».
    const [picking, setPicking] = useState(false);
    const [editor, setEditor] = useState<EditorTarget | null>(null);
    const [deleting, setDeleting] = useState<{ source: "deal" | "bump"; ids: string[]; title: string } | null>(null);
    const [lossToggle, setLossToggle] = useState<Toggle | null>(null);

    // An add-on asked for from the Stock tab opens once the products are in, and once only.
    const linkRead = useRef(false);
    useEffect(() => {
        if (linkRead.current || !canEdit || !tenantLoaded || products.length === 0) return;
        linkRead.current = true;
        const asked = addOnFromSearch(window.location.search, new Set(products.map((p) => p.id)));
        if (!asked) return;
        setEditor({
            kind: "new",
            type: "form",
            start: asked.price === undefined ? "ten_percent" : undefined,
            prefill: { type: "form", triggerProductIds: asked.withIds, offerId: asked.offerId, price: asked.price },
        });
        window.history.replaceState(null, "", "/offers");
    }, [canEdit, tenantLoaded, products]);

    const stats = statsQuery.data ?? EMPTY_STATS;
    const byId = useMemo(() => new Map<string, OfferProduct>(products.map((p) => [p.id, p])), [products]);
    const catList = useMemo(() => (categories.data ?? []).map((c) => ({ id: c.id, name: c.name })), [categories.data]);
    const catName = useMemo(() => new Map(catList.map((c) => [c.id, c.name])), [catList]);
    const groups = useMemo(() => groupBumps(bumps.data ?? []), [bumps.data]);
    const dealRows = deals.data ?? [];
    const ladders = useMemo(() => laddersOf(tiers.data ?? []), [tiers.data]);
    const builderByStep = useMemo(() => {
        const page: BuilderOfferRow[] = [];
        const cart: BuilderOfferRow[] = [];
        for (const row of builderOffers.data ?? []) (offerStep(draftFromRow(row)) === "page" ? page : cart).push(row);
        return { page, cart };
    }, [builderOffers.data]);
    const tookByProduct = useMemo(() => new Map((insights.data ?? EMPTY_INSIGHTS).quantity.map((q) => [q.product_id, q])), [insights.data]);
    const ideas = useMemo(
        () =>
            canEdit && insights.data && dismissed.data && deals.data && bumps.data
                ? buildSuggestions({ insights: insights.data, deals: deals.data, bumps: bumps.data, products: byId, dismissed: dismissed.data, now, tiers: tiers.data ?? [] })
                : [],
        [canEdit, insights.data, dismissed.data, deals.data, bumps.data, byId, now, tiers.data],
    );

    const locked = offersOn === false;
    const paused = settings.data?.offers_paused ?? false;
    const helperOn = settings.data?.confirm_helper_enabled ?? false;
    const loadFailed = deals.isError || bumps.isError || settings.isError || tiers.isError;

    const productName = (id: string) => byId.get(id)?.name ?? "…";
    const photosOf = (ids: readonly string[]) => ids.map((id) => byId.get(id)?.image_url);
    const builderTile = (row: BuilderOfferRow) => (
        <BuilderOfferTile key={row.id} row={row} products={products} groups={productGroups.data ?? []} orders={builderOrders.isSuccess ? (builderOrders.data.get(row.id) ?? 0) : null} now={now} />
    );
    const liveBuilder = (rows: readonly BuilderOfferRow[]) => rows.filter((r) => offerState(r, now) === "live").length;
    const triggerLine = (productIds: readonly string[], categoryIds: readonly string[]) => {
        const names = [...categoryIds.map((id) => t("offers.card.category", { name: catName.get(id) ?? "…" })), ...productIds.map(productName)];
        if (names.length === 0) return t("offers.card.whenAny");
        const shown = names.slice(0, TRIGGER_NAMES).join(language === "ar" ? "، " : ", ");
        const more = names.length - TRIGGER_NAMES;
        return t("offers.card.when", { names: more > 0 ? `${shown} ${t("offers.card.more", { count: more })}` : shown });
    };

    /** The card's dates: a line while it runs to a day, a pill before it
     *  starts, near its end and once it ended. */
    const schedule = (row: { starts_at: string | null; ends_at: string | null }) => {
        const s: Schedule = scheduleOf(row, now);
        if (s.state === "soon") return { line: null, pill: <Pill tone="ink">{t("offers.card.soon", { day: shortDay(s.startsDay) })}</Pill> };
        if (s.state === "ended") return { line: null, pill: <Pill tone="loss">{t("offers.card.ended")}</Pill> };
        if (s.state === "live") {
            return {
                line: t("offers.card.until", { day: shortDay(s.endsDay) }),
                pill: s.daysLeft <= DAYS_LEFT_PILL ? <Pill tone="ink">{t("offers.card.daysLeft", { count: s.daysLeft })}</Pill> : null,
            };
        }
        return { line: null, pill: null };
    };

    const dismissIdea = async (key: string) => {
        try {
            await dismiss.mutateAsync(key);
            toast({ title: t("offers.ideas.hidden"), variant: "success" });
        } catch {
            toast({ title: t("offers.saveFailed"), variant: "error" });
        }
    };

    const toggle = async (next: Toggle, confirmLoss = false) => {
        if (next.active && !confirmLoss && next.loss !== null && next.loss > 0) {
            setLossToggle(next);
            return;
        }
        try {
            await setActive.mutateAsync({ source: next.source, ids: next.ids, active: next.active, confirmLoss });
            setLossToggle(null);
        } catch (err) {
            const why = offerSaveRefusal(err);
            if (why === "below_cost" && !confirmLoss) {
                setLossToggle({ ...next, loss: null });
                return;
            }
            setLossToggle(null);
            toast({ title: why === "cost_missing" ? t("offers.err.cost_missing") : t("offers.saveFailed"), variant: "error" });
        }
    };

    const remove = async () => {
        if (!deleting) return;
        try {
            await deleteOffer.mutateAsync({ source: deleting.source, ids: deleting.ids });
            toast({ title: t("offers.deleted"), variant: "success" });
            setDeleting(null);
        } catch {
            toast({ title: t("offers.saveFailed"), variant: "error" });
        }
    };

    const setSetting = async (patch: { offers_paused?: boolean; confirm_helper_enabled?: boolean }) => {
        try {
            await saveSettings.mutateAsync(patch);
        } catch {
            toast({ title: t("offers.saveFailed"), variant: "error" });
        }
    };

    const dealCard = (row: DealRow) => {
        const offered = byId.get(row.offer_product_id);
        const last = row.last_chance_product_id ? byId.get(row.last_chance_product_id) : undefined;
        const n = offerNumbers(stats, "deal", row.id);
        const lastTaken = offerNumbers(stats, "deal", row.id, ["last_chance"]).taken;
        const shown = offerNumbers(stats, "deal", row.id, ["after_order"]).shown;
        const losing = isLosing(
            [
                { price: row.offer_price, cost: offered?.cost },
                { price: row.last_chance_price, cost: last?.cost },
            ],
            row.loss_confirmed_at !== null,
        );
        const perUnit = Math.max(lossPerUnit(row.offer_price, offered?.cost) ?? 0, row.last_chance_price !== null ? (lossPerUnit(row.last_chance_price, last?.cost) ?? 0) : 0);
        const hidden = hiddenReason(offered);
        const notes: OfferCardNote[] = [];
        if (losing && perUnit > 0) notes.push({ tone: "warn", text: t("offers.card.losingPer", { amount: formatIQD(perUnit) }) });
        if (n.refusalWarning) notes.push({ tone: "warn", text: t("offers.card.refusal") });
        if (hidden) notes.push({ tone: "hidden", text: t(`offers.hidden.${hidden}`) });
        const minutes = t(row.window_minutes <= 10 ? "offers.ed.minutesFew" : "offers.ed.minutesMany", { n: row.window_minutes });
        const when = schedule(row);
        const facts: OfferCardFact[] = [
            {
                icon: <ShoppingCart aria-hidden="true" />,
                text: triggerLine(row.trigger_product_ids, row.trigger_category_ids),
                images: photosOf(row.trigger_product_ids),
            },
            { icon: <Clock aria-hidden="true" />, text: minutes },
        ];
        if (row.last_chance_product_id && row.last_chance_price !== null) {
            facts.push({
                icon: <RotateCcw aria-hidden="true" />,
                text: t("offers.card.lastChance", { name: productName(row.last_chance_product_id), price: formatIQD(row.last_chance_price) }),
            });
        }
        if (when.line) facts.push({ icon: <CalendarDays aria-hidden="true" />, text: when.line });
        const title = t("offers.card.addFor", { name: offered?.name ?? "…", price: formatIQD(row.offer_price) });
        return (
            <OfferCard
                key={row.id}
                testId={`offer-deal-${row.id}`}
                image={offered?.image_url}
                title={title}
                name={row.name}
                facts={facts}
                pills={
                    <>
                        <Pill>{t(`offers.card.look.${row.look}`)}</Pill>
                        {when.pill}
                        {losing && (
                            <Pill tone="loss" testId={`offer-deal-${row.id}-losing`}>
                                {t("offers.card.losing")}
                            </Pill>
                        )}
                        {!row.is_active && <Pill>{t("offers.card.off")}</Pill>}
                    </>
                }
                stats={[
                    { label: t("offers.card.shown"), value: shown },
                    { label: t("offers.card.taken"), value: n.taken },
                    { label: row.last_chance_product_id ? t("offers.card.lastTaken") : t("offers.card.returned"), value: row.last_chance_product_id ? lastTaken : n.returned },
                    { label: t("offers.card.delivered"), value: n.delivered },
                ]}
                profit={n.delivered > 0 ? n.profit : null}
                notes={notes}
                active={row.is_active}
                canEdit={canEdit}
                busy={setActive.isPending}
                onToggle={(active) => toggle({ source: "deal", ids: [row.id], active, loss: perUnit })}
                onEdit={() => setEditor({ kind: "deal", row })}
                onDelete={() => setDeleting({ source: "deal", ids: [row.id], title })}
            />
        );
    };

    const bumpCard = (group: BumpGroup) => {
        const offered = byId.get(group.bump_product_id);
        const ids = group.rows.map((r) => r.id);
        const unit = offered ? addOnPrice(group, storePrice(offered)) : (group.fixed_price ?? null);
        const n = offerNumbers(stats, "bump", ids);
        const shown = offerNumbers(stats, "bump", ids, ["form"]).shown;
        const losing = isLosing([{ price: unit, cost: offered?.cost }], group.loss_confirmed);
        const perUnit = unit !== null ? (lossPerUnit(unit, offered?.cost) ?? 0) : 0;
        const hidden = hiddenReason(offered);
        const notes: OfferCardNote[] = [];
        if (losing && perUnit > 0) notes.push({ tone: "warn", text: t("offers.card.losingPer", { amount: formatIQD(perUnit) }) });
        if (n.refusalWarning) notes.push({ tone: "warn", text: t("offers.card.refusal") });
        if (hidden) notes.push({ tone: "hidden", text: t(`offers.hidden.${hidden}`) });
        const title = t("offers.card.addFor", { name: offered?.name ?? "…", price: unit !== null ? formatIQD(unit) : "…" });
        const when = schedule(group);
        return (
            <OfferCard
                key={group.key}
                testId={`offer-bump-${ids[0]}`}
                image={offered?.image_url}
                title={title}
                name={group.headline}
                facts={[
                    { icon: <ShoppingCart aria-hidden="true" />, text: triggerLine(group.trigger_product_ids, []), images: photosOf(group.trigger_product_ids) },
                    ...(when.line ? [{ icon: <CalendarDays aria-hidden="true" />, text: when.line }] : []),
                ]}
                pills={
                    <>
                        {group.fixed_price === null && group.discount_percentage > 0 && <Pill>{t("offers.card.percentOff", { pct: group.discount_percentage })}</Pill>}
                        {when.pill}
                        {losing && (
                            <Pill tone="loss" testId={`offer-bump-${ids[0]}-losing`}>
                                {t("offers.card.losing")}
                            </Pill>
                        )}
                        {!group.is_active && <Pill>{t("offers.card.off")}</Pill>}
                    </>
                }
                stats={[
                    { label: t("offers.card.shown"), value: shown },
                    { label: t("offers.card.taken"), value: n.taken },
                    { label: t("offers.card.delivered"), value: n.delivered },
                    { label: t("offers.card.returned"), value: n.returned },
                ]}
                profit={n.delivered > 0 ? n.profit : null}
                notes={notes}
                active={group.is_active}
                canEdit={canEdit}
                busy={setActive.isPending}
                onToggle={(active) => toggle({ source: "bump", ids, active, loss: perUnit })}
                onEdit={() => setEditor({ kind: "bump", group })}
                onDelete={() => setDeleting({ source: "bump", ids, title })}
            />
        );
    };

    const openNew = (type: OfferType) => setEditor({ kind: "new", type });
    const startOffer = (kind: NewOfferKind) => {
        if (kind === "free_delivery" || kind === "discount") {
            router.push(`/offers/builder?new=${kind}`);
            return;
        }
        setPicking(false);
        if (kind === "qty") setQuantity({ productId: null });
        else if (kind === "form") setEditor({ kind: "new", type: "form", start: "ten_percent" });
        else setEditor({ kind: "new", type: "after", start: kind === "after_last" ? "last_chance" : undefined });
    };

    const lanes = {
        page: ladders.length + builderByStep.page.length,
        cart: groups.length + builderByStep.cart.length,
    };

    return (
        <div className="bidi-text min-h-screen w-full px-6 pb-8 pt-4 max-md:px-4 max-md:pt-1" data-testid="offers-page">
            <div className="flex w-full flex-col gap-5">
                <header className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                        <span className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-[#EFFF00] text-[#121212] ring-1 ring-[#121212]/10 max-md:hidden" aria-hidden="true">
                            <Gift className="h-6 w-6" />
                        </span>
                        <div className="flex flex-col gap-1">
                            <h1 className="text-left text-[32px] font-black leading-tight tracking-[-0.03em] text-foreground max-md:hidden">{t("offers.title")}</h1>
                            <p className="text-left text-sm text-muted" dir="auto">
                                {t("offers.subtitle")}
                            </p>
                        </div>
                    </div>
                    {!locked && (
                        <div className="flex flex-wrap items-center gap-3">
                            <label
                                className={cn(
                                    "inline-flex h-12 cursor-pointer items-center gap-3 rounded-2xl border px-4 text-sm font-bold",
                                    paused ? "border-[#E5243B]/40 bg-[#E5243B]/10 text-[#E5243B] dark:border-amber-400/35 dark:bg-amber-400/10 dark:text-amber-200" : "border-[var(--card-border)] bg-[var(--card-bg)] text-foreground",
                                )}
                                data-testid="offers-pause"
                            >
                                <span className={cn("h-2.5 w-2.5 rounded-full", paused ? "bg-[#E5243B] dark:bg-amber-400" : "bg-[#0E9F6E]")} aria-hidden="true" />
                                <span dir="auto">{paused ? t("offers.paused") : t("offers.on")}</span>
                                <Switch
                                    checked={!paused}
                                    disabled={!canEdit || !settings.isSuccess || saveSettings.isPending}
                                    onCheckedChange={(on) => setSetting({ offers_paused: !on })}
                                    aria-label={t("offers.pauseLabel")}
                                    data-testid="offers-pause-switch"
                                />
                            </label>
                            <Link href="/offers/codes" className={QUIET_BTN} data-testid="offers-codes-link">
                                <Ticket className="h-4 w-4" aria-hidden="true" />
                                {t("offers.cd.link")}
                            </Link>
                            {canSeeMoney && (
                                <Link href="/offers/partners" className={QUIET_BTN} data-testid="offers-partners-link">
                                    <HandCoins className="h-4 w-4" aria-hidden="true" />
                                    {t("offers.pt.link")}
                                </Link>
                            )}
                            <Link href="/offers/results" className={QUIET_BTN} data-testid="offers-results-link">
                                <ChartNoAxesColumn className="h-4 w-4" aria-hidden="true" />
                                {t("offers.res.link")}
                            </Link>
                            {canSeeMoney && (priceTests.data?.length ?? 0) > 0 && (
                                <Link href="/offers/price-tests" className={QUIET_BTN} data-testid="offers-price-test">
                                    <FlaskConical className="h-4 w-4" aria-hidden="true" />
                                    {t("offers.priceTest")}
                                </Link>
                            )}
                            {canEdit && (
                                <button type="button" onClick={() => setPicking(true)} className={PRIMARY_BTN} data-testid="offers-new">
                                    <Plus className="h-4 w-4" aria-hidden="true" />
                                    {t("offers.new")}
                                </button>
                            )}
                        </div>
                    )}
                </header>

                {locked ? (
                    <LockedOffers showUpgrade={!inPlayApp} />
                ) : (
                    <>
                        {paused && (
                            <p role="status" className={cn(CARD, "px-5 py-4 text-left text-sm font-semibold text-foreground")} dir="auto" data-testid="offers-paused-note">
                                {t("offers.pausedHint")}
                            </p>
                        )}
                        {!canEdit && (
                            <p className="text-left text-sm text-muted" dir="auto">
                                {t("offers.readOnly")}
                            </p>
                        )}
                        {loadFailed && (
                            <p role="alert" className={cn(CARD, "px-5 py-4 text-left text-sm text-muted")} dir="auto">
                                {t("offers.loadFailed")}
                            </p>
                        )}

                        <NumbersBand stats={stats} loading={statsQuery.isPending} />

                        <OfferIdeas
                            ideas={ideas}
                            products={byId}
                            canSeeCost={stats.can_see_cost}
                            busy={dismiss.isPending}
                            onDismiss={(idea) => dismissIdea(idea.key)}
                            onMake={(idea) =>
                                setEditor({
                                    kind: "new",
                                    type: idea.kind,
                                    prefill: { type: idea.kind, triggerProductIds: [idea.fromId], offerId: idea.toId, price: idea.price },
                                })
                            }
                        />

                        <h2 className="mt-1 text-left text-xl font-black tracking-[-0.02em] text-foreground" dir="auto">
                            {t("offers.journey")}
                        </h2>
                        <div className="grid gap-5 lg:grid-cols-2 xl:grid-cols-4">
                            <Lane
                                n={1}
                                icon={<Layers aria-hidden="true" />}
                                title={t("offers.lane.qty")}
                                hint={t("offers.lane.qtyHint")}
                                count={lanes.page}
                                live={ladders.length + liveBuilder(builderByStep.page)}
                                loading={tiers.isPending}
                                onAdd={canEdit ? () => setQuantity({ productId: null }) : undefined}
                                testId="offers-lane-qty"
                            >
                                {builderByStep.page.map(builderTile)}
                                {ladders.map((l) => (
                                    <QuantityCard
                                        key={l.productId}
                                        product={byId.get(l.productId)}
                                        rows={l.rows}
                                        took={insights.isSuccess ? (tookByProduct.get(l.productId) ?? { orders: 0, multi: 0 }) : null}
                                        canEdit={canEdit}
                                        onEdit={() => setQuantity({ productId: l.productId })}
                                    />
                                ))}
                            </Lane>
                            <Lane
                                n={2}
                                icon={<ShoppingBag aria-hidden="true" />}
                                title={t("offers.lane.cart")}
                                hint={t("offers.lane.formHint")}
                                count={lanes.cart}
                                live={groups.filter((g) => g.is_active).length + liveBuilder(builderByStep.cart)}
                                loading={bumps.isPending}
                                onAdd={canEdit ? () => openNew("form") : undefined}
                                testId="offers-lane-form"
                            >
                                {builderByStep.cart.map(builderTile)}
                                {groups.map(bumpCard)}
                            </Lane>
                            <Lane
                                n={3}
                                icon={<Sparkles aria-hidden="true" />}
                                title={t("offers.lane.after")}
                                hint={t("offers.lane.afterHint")}
                                count={dealRows.length}
                                live={dealRows.filter((r) => r.is_active).length}
                                loading={deals.isPending}
                                onAdd={canEdit ? () => openNew("after") : undefined}
                                testId="offers-lane-after"
                            >
                                {dealRows.map(dealCard)}
                            </Lane>
                            <Lane
                                n={4}
                                icon={<PhoneCall aria-hidden="true" />}
                                title={t("offers.lane.confirm")}
                                hint={t("offers.lane.confirmHint")}
                                count={1}
                                live={helperOn ? 1 : 0}
                                loading={settings.isPending}
                                last
                                testId="offers-lane-confirm"
                            >
                                <ConfirmHelperCard
                                    on={helperOn}
                                    canEdit={canEdit}
                                    busy={!settings.isSuccess || saveSettings.isPending}
                                    shown={placementNumbers(stats, "confirm_helper").shown}
                                    taken={placementNumbers(stats, "confirm_helper").taken}
                                    onToggle={(on) => setSetting({ confirm_helper_enabled: on })}
                                />
                            </Lane>
                        </div>
                    </>
                )}
            </div>

            {picking && <NewOfferDialog onPick={startOffer} onClose={() => setPicking(false)} />}
            {editor && (
                <OfferEditor
                    target={editor}
                    products={products}
                    categories={catList}
                    allBumps={bumps.data ?? []}
                    canSeeCost={stats.can_see_cost}
                    onClose={() => setEditor(null)}
                />
            )}
            {quantity && <QuantityEditor productId={quantity.productId} products={products} tiers={tiers.data ?? []} canSeeCost={stats.can_see_cost} onClose={() => setQuantity(null)} />}
            {deleting && <DeleteOfferDialog title={deleting.title} busy={deleteOffer.isPending} onConfirm={remove} onCancel={() => setDeleting(null)} />}
            {lossToggle && <LossDialog lossPerUnit={lossToggle.loss} busy={setActive.isPending} onCancel={() => setLossToggle(null)} onConfirm={() => toggle(lossToggle, true)} />}
        </div>
    );
}

/** How many dots the take tile draws: one for every 10 who saw an offer. */
const TAKE_DOTS = 10;

/** The last 30 days across every offer, as four big figures: profit after
 *  delivery (only for members who may see cost), orders that took one, how
 *  many took it of every 100 who saw it, and returns with and without an
 *  offer side by side. */
function NumbersBand({ stats, loading }: { stats: typeof EMPTY_STATS; loading: boolean }) {
    const { t } = useLanguage();
    const n = shopNumbers(stats);
    const rate = takeRate(n);
    const withOffer = returnRate(n.delivered + n.returned, n.returned);
    const without = returnRate(stats.baseline.closed, stats.baseline.returned);
    const pct = (v: number | null) => (v === null ? "—" : `${v}%`);
    const days = (
        <span className="inline-flex items-center gap-1.5 rounded-full bg-current/[0.08] px-2.5 py-1 text-[11px] font-semibold" dir="auto">
            <CalendarDays className="h-3 w-3" aria-hidden="true" />
            {t("offers.days")}
        </span>
    );
    const lit = rate === null ? 0 : Math.min(TAKE_DOTS, Math.max(rate > 0 ? 1 : 0, Math.round(rate / TAKE_DOTS)));
    return (
        <section className={cn("grid gap-4 max-md:grid-cols-2 max-md:gap-3 md:grid-cols-2", stats.can_see_cost ? "xl:grid-cols-4" : "xl:grid-cols-3")} aria-busy={loading} data-testid="offers-strip">
            {stats.can_see_cost && (
                <NumberTile
                    testId="offers-strip-profit"
                    yellow
                    icon={<TrendingUp aria-hidden="true" />}
                    label={t("offers.stat.profit")}
                    figure={n.profit === null ? "—" : `${n.profit < 0 ? "−" : ""}${Math.abs(n.profit).toLocaleString("en-US")}`}
                    unit={n.profit === null ? null : t("offers.bo.iqd")}
                    loading={loading}
                    foot={
                        n.profit === null ? (
                            <p className="text-left text-[11px] font-semibold opacity-70" dir="auto">
                                {t("offers.stat.profitHidden")}
                            </p>
                        ) : (
                            days
                        )
                    }
                />
            )}
            <NumberTile
                testId="offers-strip-orders"
                icon={<ShoppingBag aria-hidden="true" />}
                label={t("offers.stat.orders")}
                figure={n.orders.toLocaleString("en-US")}
                loading={loading}
                foot={days}
            />
            <NumberTile
                testId="offers-strip-take"
                icon={<Users aria-hidden="true" />}
                label={t("offers.stat.take")}
                figure={rate === null ? "—" : rate.toLocaleString("en-US")}
                unit={rate === null ? null : t("offers.stat.takeOf")}
                loading={loading}
                foot={
                    <span className="flex items-center gap-1.5" aria-hidden="true">
                        {Array.from({ length: TAKE_DOTS }, (_, i) => (
                            <span key={i} className={cn("h-3 w-3 rounded-full", i < lit ? "bg-[var(--ink)] dark:bg-[#EFFF00] max-md:dark:bg-[#ffd29a]" : "bg-[var(--card-border)]")} />
                        ))}
                    </span>
                }
            />
            <NumberTile
                testId="offers-strip-returns"
                icon={<Undo2 aria-hidden="true" />}
                label={t("offers.stat.returned")}
                figure={pct(withOffer)}
                loading={loading}
                foot={
                    <div className="flex flex-col gap-1.5">
                        {[
                            { key: "with", label: t("offers.stat.with"), v: withOffer, strong: true },
                            { key: "without", label: t("offers.stat.without"), v: without, strong: false },
                        ].map((bar) => (
                            <div key={bar.key} className="grid grid-cols-[72px_minmax(0,1fr)_40px] items-center gap-2 text-[11px] font-semibold">
                                <span className="truncate text-left text-muted" dir="auto">
                                    {bar.label}
                                </span>
                                <span className="h-2 overflow-hidden rounded-full bg-[var(--background-soft)]">
                                    <span
                                        className={cn("block h-full rounded-full", bar.strong ? "bg-[var(--ink)] dark:bg-[#EFFF00] max-md:dark:bg-[#ffd29a]" : "bg-[var(--card-border)]")}
                                        style={{ width: `${Math.min(100, bar.v ?? 0)}%` }}
                                    />
                                </span>
                                <span className="text-right tabular-nums text-foreground">{pct(bar.v)}</span>
                            </div>
                        ))}
                    </div>
                }
            />
        </section>
    );
}

function NumberTile({
    testId,
    yellow = false,
    icon,
    label,
    figure,
    unit = null,
    foot,
    loading,
}: {
    testId: string;
    yellow?: boolean;
    icon: ReactNode;
    label: string;
    figure: string;
    unit?: string | null;
    foot: ReactNode;
    loading: boolean;
}) {
    return (
        <div
            className={cn(
                "flex min-h-[164px] min-w-0 flex-col gap-3 rounded-[24px] border p-5 max-md:min-h-[148px] max-md:p-4",
                yellow ? "border-[#121212]/10 bg-[#EFFF00] text-[#121212] max-md:border-transparent max-md:bg-[#1d1715] max-md:text-white" : "border-[var(--card-border)] bg-[var(--card-bg)] text-foreground shadow-[0_18px_40px_-34px_rgba(30,30,30,0.55)]",
            )}
            data-testid={testId}
        >
            <div className="flex items-start gap-3">
                <span className={cn("grid h-9 w-9 shrink-0 place-items-center rounded-xl [&_svg]:h-4 [&_svg]:w-4", "max-md:hidden", yellow ? "bg-[#121212]/[0.08]" : "bg-[var(--background-soft)]")}>{icon}</span>
                <p className={cn("line-clamp-2 min-w-0 flex-1 text-left text-xs font-semibold leading-5", yellow ? "text-[#121212]/70 max-md:text-white/70" : "text-muted")} dir="auto">
                    {label}
                </p>
            </div>
            <p className={cn("flex min-w-0 items-baseline gap-1.5", loading && "opacity-40")}>
                <span className="truncate text-[40px] font-black leading-none tracking-[-0.04em] tabular-nums max-md:text-[32px]">{figure}</span>
                {unit && (
                    <span className="shrink-0 text-sm font-bold opacity-60" dir="auto">
                        {unit}
                    </span>
                )}
            </p>
            <div className="mt-auto">{foot}</div>
        </div>
    );
}

/** One step of the shopper's path: a numbered station card (yellow while
 *  something there runs), a dashed line to the next step on wide screens,
 *  and the offers that show there. */
function Lane({
    n,
    icon,
    title,
    hint,
    count,
    live,
    loading,
    onAdd,
    last = false,
    testId,
    children,
}: {
    n: number;
    icon: ReactNode;
    title: string;
    hint: string;
    count: number;
    live: number;
    loading: boolean;
    onAdd?: () => void;
    last?: boolean;
    testId: string;
    children: ReactNode;
}) {
    const { t } = useLanguage();
    const on = live > 0;
    return (
        <section className="flex min-w-0 flex-col gap-3" data-testid={testId}>
            <header className={cn(CARD, "relative flex min-h-[108px] items-start gap-3 p-4")}>
                <span
                    className={cn(
                        "grid h-10 w-10 shrink-0 place-items-center rounded-full text-base font-black tabular-nums",
                        on ? "bg-[#EFFF00] text-[#121212] ring-2 ring-[#121212] max-md:bg-[#ffd29a] max-md:text-[#1d1715] max-md:ring-0" : "bg-[var(--background-soft)] text-muted",
                    )}
                >
                    {n}
                </span>
                <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                        <span className="hidden shrink-0 text-muted min-[1400px]:inline-flex [&_svg]:h-4 [&_svg]:w-4">{icon}</span>
                        <h3 className="min-w-0 text-left text-[15px] font-black leading-snug text-foreground" dir="auto">
                            {title}
                        </h3>
                    </div>
                    <p className="mt-1 line-clamp-2 text-left text-xs leading-5 text-muted" dir="auto">
                        {hint}
                    </p>
                </div>
                <span
                    className={cn(
                        "shrink-0 rounded-full px-2.5 py-1 text-[11px] font-bold tabular-nums",
                        on ? "bg-[var(--ink)] text-white dark:bg-[#EFFF00] max-md:dark:bg-[#ffd29a] dark:text-[#121212]" : "bg-[var(--background-soft)] text-muted",
                    )}
                    dir="auto"
                >
                    {t("offers.lane.live", { n: live })}
                </span>
                {!last && <span aria-hidden="true" className="absolute -right-5 top-1/2 hidden w-5 border-t-2 border-dashed border-[var(--card-border)] xl:block" />}
            </header>
            {loading ? (
                <div className="h-40 animate-pulse rounded-[24px] bg-[var(--card-border)]/40" aria-busy="true" />
            ) : (
                <>
                    {children}
                    {count === 0 && onAdd === undefined && (
                        <p className="rounded-[22px] border border-dashed border-[var(--card-border)] px-4 py-6 text-center text-sm text-muted" dir="auto">
                            {t("offers.lane.empty")}
                        </p>
                    )}
                    {onAdd && (
                        <button
                            type="button"
                            onClick={onAdd}
                            className={cn(
                                "flex items-center justify-center gap-2.5 rounded-[22px] border-2 border-dashed border-[var(--card-border)] text-sm font-bold text-foreground transition-colors hover:border-[var(--ink)] hover:bg-[#EFFF00]/25",
                                count === 0 ? "min-h-[132px] flex-col" : "min-h-14",
                            )}
                            data-testid={`${testId}-add`}
                        >
                            <span className={cn("grid place-items-center rounded-full bg-[var(--ink)] text-white dark:bg-[#EFFF00] max-md:dark:bg-[#ffd29a] dark:text-[#121212]", count === 0 ? "h-10 w-10" : "h-7 w-7")}>
                                <Plus className="h-4 w-4" aria-hidden="true" />
                            </span>
                            <span dir="auto">{t("offers.lane.add")}</span>
                        </button>
                    )}
                </>
            )}
        </section>
    );
}

function ConfirmHelperCard({ on, canEdit, busy, shown, taken, onToggle }: { on: boolean; canEdit: boolean; busy: boolean; shown: number; taken: number; onToggle: (on: boolean) => void }) {
    const { t } = useLanguage();
    return (
        <article className={cn(CARD, "flex flex-col gap-3 p-4 shadow-[0_18px_40px_-34px_rgba(30,30,30,0.55)]", !on && "bg-[var(--background)] shadow-none")} data-testid="offers-helper">
            <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                    <p className="text-left text-sm font-bold text-foreground" dir="auto">
                        {t("offers.helper.title")}
                    </p>
                    <p className="mt-1 text-left text-xs text-muted" dir="auto">
                        {t("offers.helper.body")}
                    </p>
                </div>
                <Switch checked={on} disabled={!canEdit || busy} onCheckedChange={onToggle} aria-label={t("offers.helper.toggle")} data-testid="offers-helper-switch" />
            </div>
            <p className="text-left text-xs text-muted" dir="auto">
                {t("offers.helper.uses")}
            </p>
            <dl className="grid grid-cols-2 divide-x divide-[var(--card-border)] rounded-2xl bg-[var(--background-soft)] py-2.5 text-center">
                <div>
                    <dt className="text-[11px] text-muted" dir="auto">
                        {t("offers.helper.shown")}
                    </dt>
                    <dd className="text-lg font-black leading-none tabular-nums text-foreground">{shown.toLocaleString("en-US")}</dd>
                </div>
                <div>
                    <dt className="text-[11px] text-muted" dir="auto">
                        {t("offers.helper.taken")}
                    </dt>
                    <dd className="text-lg font-black leading-none tabular-nums text-foreground">{taken.toLocaleString("en-US")}</dd>
                </div>
            </dl>
        </article>
    );
}

/** The 9,000 plan: what each step would hold, with the way up. */
function LockedOffers({ showUpgrade }: { showUpgrade: boolean }) {
    const { t } = useLanguage();
    const lanes = [
        { key: "form", icon: <ShoppingBag className="h-4 w-4" aria-hidden="true" />, title: t("offers.lane.form"), hint: t("offers.lane.formHint") },
        { key: "after", icon: <Sparkles className="h-4 w-4" aria-hidden="true" />, title: t("offers.lane.after"), hint: t("offers.lane.afterHint") },
        { key: "confirm", icon: <PhoneCall className="h-4 w-4" aria-hidden="true" />, title: t("offers.lane.confirm"), hint: t("offers.lane.confirmHint") },
    ];
    return (
        <div className="flex flex-col gap-5" data-testid="offers-locked">
            <section className={cn(CARD, "flex flex-wrap items-center justify-between gap-4 p-5")}>
                <div className="flex items-start gap-3">
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-[var(--card-border)]/60 text-foreground">
                        <Lock className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                        <p className="text-left text-base font-bold text-foreground" dir="auto">
                            {t("offers.lock.title")}
                        </p>
                        <p className="text-left text-sm text-muted" dir="auto">
                            {t("offers.lock.body")}
                        </p>
                    </div>
                </div>
                {showUpgrade && (
                    <Link href={settingsHref("billing", "plans")} className={PRIMARY_BTN} data-testid="offers-upgrade">
                        {t("offers.lock.upgrade")}
                    </Link>
                )}
            </section>
            <div className="grid gap-5 lg:grid-cols-3">
                {lanes.map((lane) => (
                    <section key={lane.key} className={cn(CARD, "flex items-start gap-3 p-5")}>
                        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--card-border)]/60 text-foreground">{lane.icon}</span>
                        <div className="min-w-0 flex-1">
                            <p className="flex items-center gap-2 text-left text-sm font-bold text-foreground" dir="auto">
                                {lane.title}
                                <Lock className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
                            </p>
                            <p className="text-left text-xs text-muted" dir="auto">
                                {lane.hint}
                            </p>
                        </div>
                    </section>
                ))}
            </div>
        </div>
    );
}
