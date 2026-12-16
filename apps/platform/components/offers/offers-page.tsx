"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { FlaskConical, Layers, Wand2, Lock, PhoneCall, Plus, ShoppingBag, Sparkles } from "lucide-react";
import { Switch } from "@scheniders/ui/switch";
import { offersAllowed } from "@scheniders/shared";
import { useCategoriesQuery } from "@/hooks/use-categories-query";
import { useLanguage } from "@/hooks/use-language";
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
import { useTenant } from "@/hooks/use-tenant";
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
import { scheduleOf, shortDay, type Schedule } from "@/lib/offers/offer-dates";
import { EMPTY_INSIGHTS, buildSuggestions } from "@/lib/offers/offer-suggestions";
import { type TierRow } from "@/lib/offers/quantity-ladder";
import { cn, formatIQD } from "@/lib/utils";
import { OfferCard, type OfferCardNote } from "./offer-card";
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
    const tenant = useTenant();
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
    const tenantLoaded = tenant.isSuccess && !!tenant.data && offersAllowed(tenant.data);
    const insights = useOfferInsights({ enabled: tenantLoaded });
    const dismissed = useDismissedSuggestions({ enabled: tenantLoaded && canEdit });
    const dismiss = useDismissSuggestion();
    const tiers = useOfferTiers({ enabled: tenantLoaded });
    const [quantity, setQuantity] = useState<{ productId: string | null } | null>(null);
    // The cards' «يبدأ» / «باقي» / «خلص» follow the clock while the page stays open.
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => {
        const id = window.setInterval(() => setNow(Date.now()), 60_000);
        return () => window.clearInterval(id);
    }, []);

    const [editor, setEditor] = useState<EditorTarget | null>(null);
    const [deleting, setDeleting] = useState<{ source: "deal" | "bump"; ids: string[]; title: string } | null>(null);
    const [lossToggle, setLossToggle] = useState<Toggle | null>(null);

    const stats = statsQuery.data ?? EMPTY_STATS;
    const byId = useMemo(() => new Map<string, OfferProduct>(products.map((p) => [p.id, p])), [products]);
    const catList = useMemo(() => (categories.data ?? []).map((c) => ({ id: c.id, name: c.name })), [categories.data]);
    const catName = useMemo(() => new Map(catList.map((c) => [c.id, c.name])), [catList]);
    const groups = useMemo(() => groupBumps(bumps.data ?? []), [bumps.data]);
    const dealRows = deals.data ?? [];
    const ladders = useMemo(() => laddersOf(tiers.data ?? []), [tiers.data]);
    const tookByProduct = useMemo(() => new Map((insights.data ?? EMPTY_INSIGHTS).quantity.map((q) => [q.product_id, q])), [insights.data]);
    const ideas = useMemo(
        () =>
            canEdit && insights.data && dismissed.data && deals.data && bumps.data
                ? buildSuggestions({ insights: insights.data, deals: deals.data, bumps: bumps.data, products: byId, dismissed: dismissed.data, now, tiers: tiers.data ?? [] })
                : [],
        [canEdit, insights.data, dismissed.data, deals.data, bumps.data, byId, now, tiers.data],
    );

    const locked = tenant.isSuccess && !(tenant.data && offersAllowed(tenant.data));
    const paused = settings.data?.offers_paused ?? false;
    const helperOn = settings.data?.confirm_helper_enabled ?? false;
    const loadFailed = deals.isError || bumps.isError || settings.isError || tiers.isError;

    const productName = (id: string) => byId.get(id)?.name ?? "…";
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
        const lines = [triggerLine(row.trigger_product_ids, row.trigger_category_ids), minutes];
        if (row.last_chance_product_id && row.last_chance_price !== null) {
            lines.push(t("offers.card.lastChance", { name: productName(row.last_chance_product_id), price: formatIQD(row.last_chance_price) }));
        }
        if (when.line) lines.push(when.line);
        const title = t("offers.card.addFor", { name: offered?.name ?? "…", price: formatIQD(row.offer_price) });
        return (
            <OfferCard
                key={row.id}
                testId={`offer-deal-${row.id}`}
                image={offered?.image_url}
                title={title}
                name={row.name}
                lines={lines}
                pills={
                    <>
                        <Pill>{t(`offers.card.look.${row.look}`)}</Pill>
                        {when.pill}
                        {losing && <Pill tone="loss" testId={`offer-deal-${row.id}-losing`}>{t("offers.card.losing")}</Pill>}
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
                lines={when.line ? [triggerLine(group.trigger_product_ids, []), when.line] : [triggerLine(group.trigger_product_ids, [])]}
                pills={
                    <>
                        {group.fixed_price === null && group.discount_percentage > 0 && <Pill>{t("offers.card.percentOff", { pct: group.discount_percentage })}</Pill>}
                        {when.pill}
                        {losing && <Pill tone="loss" testId={`offer-bump-${ids[0]}-losing`}>{t("offers.card.losing")}</Pill>}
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

    const openNew = (type: OfferType | null) => setEditor({ kind: "new", type });

    return (
        <div className="min-h-screen p-6 md:p-8" data-testid="offers-page">
            <div className="mx-auto flex max-w-[1280px] flex-col gap-5">
                <header className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="text-3xl font-bold tracking-tight text-foreground">{t("offers.title")}</h1>
                        <p className="mt-0.5 text-left text-sm text-muted" dir="auto">
                            {t("offers.subtitle")}
                        </p>
                    </div>
                    {!locked && (
                        <div className="flex flex-wrap items-center gap-3">
                            {canSeeMoney && (priceTests.data?.length ?? 0) > 0 && (
                                <Link href="/offers/price-tests" className={QUIET_BTN} data-testid="offers-price-test">
                                    <FlaskConical className="h-4 w-4" aria-hidden="true" />
                                    {t("offers.priceTest")}
                                </Link>
                            )}
                            <Link href="/offers/builder" className={QUIET_BTN} data-testid="offers-builder-link">
                                <Wand2 className="h-4 w-4" aria-hidden="true" />
                                {t("ob.title")}
                            </Link>
                            <label className={cn(QUIET_BTN, "cursor-pointer gap-3")} data-testid="offers-pause">
                                <span dir="auto">{paused ? t("offers.paused") : t("offers.on")}</span>
                                <Switch
                                    checked={!paused}
                                    disabled={!canEdit || !settings.isSuccess || saveSettings.isPending}
                                    onCheckedChange={(on) => setSetting({ offers_paused: !on })}
                                    aria-label={t("offers.pauseLabel")}
                                    data-testid="offers-pause-switch"
                                />
                            </label>
                            {canEdit && (
                                <button type="button" onClick={() => openNew(null)} className={PRIMARY_BTN} data-testid="offers-new">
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

                        <ShopStrip stats={stats} loading={statsQuery.isPending} />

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

                        <div className="grid gap-5 lg:grid-cols-2 xl:grid-cols-4">
                            <Lane
                                n={1}
                                icon={<Layers className="h-4 w-4" aria-hidden="true" />}
                                title={t("offers.lane.qty")}
                                hint={t("offers.lane.qtyHint")}
                                count={ladders.length}
                                loading={tiers.isPending}
                                onAdd={canEdit ? () => setQuantity({ productId: null }) : undefined}
                                testId="offers-lane-qty"
                            >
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
                                icon={<ShoppingBag className="h-4 w-4" aria-hidden="true" />}
                                title={t("offers.lane.form")}
                                hint={t("offers.lane.formHint")}
                                count={groups.length}
                                loading={bumps.isPending}
                                onAdd={canEdit ? () => openNew("form") : undefined}
                                testId="offers-lane-form"
                            >
                                {groups.map(bumpCard)}
                            </Lane>
                            <Lane
                                n={3}
                                icon={<Sparkles className="h-4 w-4" aria-hidden="true" />}
                                title={t("offers.lane.after")}
                                hint={t("offers.lane.afterHint")}
                                count={dealRows.length}
                                loading={deals.isPending}
                                onAdd={canEdit ? () => openNew("after") : undefined}
                                testId="offers-lane-after"
                            >
                                {dealRows.map(dealCard)}
                            </Lane>
                            <Lane
                                n={4}
                                icon={<PhoneCall className="h-4 w-4" aria-hidden="true" />}
                                title={t("offers.lane.confirm")}
                                hint={t("offers.lane.confirmHint")}
                                count={helperOn ? 1 : 0}
                                loading={settings.isPending}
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

            {editor && (
                <OfferEditor
                    target={editor}
                    products={products}
                    categories={catList}
                    allBumps={bumps.data ?? []}
                    canSeeCost={stats.can_see_cost}
                    onClose={() => setEditor(null)}
                    onQuantity={() => {
                        setEditor(null);
                        setQuantity({ productId: null });
                    }}
                />
            )}
            {quantity && (
                <QuantityEditor
                    productId={quantity.productId}
                    products={products}
                    tiers={tiers.data ?? []}
                    canSeeCost={stats.can_see_cost}
                    onClose={() => setQuantity(null)}
                />
            )}
            {deleting && <DeleteOfferDialog title={deleting.title} busy={deleteOffer.isPending} onConfirm={remove} onCancel={() => setDeleting(null)} />}
            {lossToggle && (
                <LossDialog
                    lossPerUnit={lossToggle.loss}
                    busy={setActive.isPending}
                    onCancel={() => setLossToggle(null)}
                    onConfirm={() => toggle(lossToggle, true)}
                />
            )}
        </div>
    );
}

/** The last 30 days across every offer: profit after delivery (only for
 *  members who may see cost), orders that took one, how many took it of
 *  every 100 who saw it, and returns with and without an offer. */
function ShopStrip({ stats, loading }: { stats: typeof EMPTY_STATS; loading: boolean }) {
    const { t } = useLanguage();
    const n = shopNumbers(stats);
    const rate = takeRate(n);
    const withOffer = returnRate(n.delivered + n.returned, n.returned);
    const without = returnRate(stats.baseline.closed, stats.baseline.returned);
    const pct = (v: number | null) => (v === null ? "—" : `${v}%`);
    const tiles: Array<{ key: string; label: string; value: ReactNode; sub?: string }> = [
        ...(stats.can_see_cost
            ? [
                  {
                      key: "profit",
                      label: t("offers.stat.profit"),
                      value: n.profit !== null ? formatIQD(n.profit) : "—",
                      sub: n.profit === null ? t("offers.stat.profitHidden") : undefined,
                  },
              ]
            : []),
        { key: "orders", label: t("offers.stat.orders"), value: n.orders.toLocaleString("en-US") },
        { key: "take", label: t("offers.stat.take"), value: rate === null ? "—" : rate.toLocaleString("en-US") },
        { key: "returns", label: t("offers.stat.returns"), value: `${pct(withOffer)} / ${pct(without)}` },
    ];
    return (
        <section className={cn(CARD, "grid gap-4 p-5", tiles.length === 4 ? "md:grid-cols-4" : "md:grid-cols-3")} aria-busy={loading} data-testid="offers-strip">
            {tiles.map((tile) => (
                <div key={tile.key} className="min-w-0" data-testid={`offers-strip-${tile.key}`}>
                    <p className="text-left text-xs text-muted" dir="auto">
                        {tile.label}
                    </p>
                    <p className={cn("mt-1 text-2xl font-bold tabular-nums text-foreground", loading && "opacity-40")}>{tile.value}</p>
                    {tile.sub && (
                        <p className="mt-0.5 text-left text-[11px] text-muted" dir="auto">
                            {tile.sub}
                        </p>
                    )}
                </div>
            ))}
            <p className="text-left text-[11px] text-muted md:col-span-full" dir="auto">
                {t("offers.days")}
            </p>
        </section>
    );
}

function Lane({
    n,
    icon,
    title,
    hint,
    count,
    loading,
    onAdd,
    testId,
    children,
}: {
    n: number;
    icon: ReactNode;
    title: string;
    hint: string;
    count: number;
    loading: boolean;
    onAdd?: () => void;
    testId: string;
    children: ReactNode;
}) {
    const { t } = useLanguage();
    return (
        <section className="flex min-w-0 flex-col gap-3" data-testid={testId}>
            <div className="flex items-start gap-3 px-1">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--ink)] text-white dark:bg-[#EFFF00] dark:text-[#121212]">{icon}</span>
                <div className="min-w-0 flex-1">
                    <h2 className="flex items-center gap-2 text-left text-base font-bold text-foreground" dir="auto">
                        <span className="text-muted tabular-nums">{n}</span>
                        {title}
                        <span className="rounded-full bg-[var(--card-border)]/60 px-2 text-xs font-semibold tabular-nums text-foreground">{count}</span>
                    </h2>
                    <p className="text-left text-xs text-muted" dir="auto">
                        {hint}
                    </p>
                </div>
            </div>
            {loading ? (
                <div className="h-40 animate-pulse rounded-[24px] bg-[var(--card-border)]/40" aria-busy="true" />
            ) : (
                <>
                    {children}
                    {count === 0 && onAdd !== undefined && (
                        <p className="px-1 text-left text-sm text-muted" dir="auto">
                            {t("offers.lane.empty")}
                        </p>
                    )}
                    {onAdd && (
                        <button
                            type="button"
                            onClick={onAdd}
                            className="flex min-h-14 items-center justify-center gap-2 rounded-[24px] border border-dashed border-[var(--card-border)] text-sm font-semibold text-foreground hover:bg-[var(--card-hover,transparent)]"
                            data-testid={`${testId}-add`}
                        >
                            <Plus className="h-4 w-4" aria-hidden="true" />
                            {t("offers.lane.add")}
                        </button>
                    )}
                </>
            )}
        </section>
    );
}

function ConfirmHelperCard({
    on,
    canEdit,
    busy,
    shown,
    taken,
    onToggle,
}: {
    on: boolean;
    canEdit: boolean;
    busy: boolean;
    shown: number;
    taken: number;
    onToggle: (on: boolean) => void;
}) {
    const { t } = useLanguage();
    return (
        <article className={cn(CARD, "flex flex-col gap-3 p-4", !on && "opacity-80")} data-testid="offers-helper">
            <div className="flex items-start gap-3">
                <div className="min-w-0 flex-1">
                    <p className="text-left text-sm font-bold text-foreground" dir="auto">
                        {t("offers.helper.title")}
                    </p>
                    <p className="mt-1 text-left text-xs text-muted" dir="auto">
                        {t("offers.helper.body")}
                    </p>
                </div>
                <Switch
                    checked={on}
                    disabled={!canEdit || busy}
                    onCheckedChange={onToggle}
                    aria-label={t("offers.helper.toggle")}
                    data-testid="offers-helper-switch"
                />
            </div>
            <p className="text-left text-xs text-muted" dir="auto">
                {t("offers.helper.uses")}
            </p>
            <dl className="grid grid-cols-2 gap-2 rounded-2xl bg-[var(--card-border)]/25 px-3 py-2">
                <div>
                    <dt className="text-[11px] text-muted" dir="auto">
                        {t("offers.helper.shown")}
                    </dt>
                    <dd className="text-sm font-bold tabular-nums text-foreground">{shown.toLocaleString("en-US")}</dd>
                </div>
                <div>
                    <dt className="text-[11px] text-muted" dir="auto">
                        {t("offers.helper.taken")}
                    </dt>
                    <dd className="text-sm font-bold tabular-nums text-foreground">{taken.toLocaleString("en-US")}</dd>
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
                    <section key={lane.key} className={cn(CARD, "flex items-start gap-3 p-5 opacity-70")}>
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
