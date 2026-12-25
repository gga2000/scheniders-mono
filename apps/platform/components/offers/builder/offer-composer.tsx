"use client";

import { useMemo, useState, type ReactNode } from "react";
import { CalendarDays, Check, Info, Layers, MapPin, Package, Percent, Plus, ShoppingCart, Store, Tag, Ticket, Truck, X, Boxes, Hash, Smartphone, Sparkles } from "lucide-react";
import Link from "next/link";
import { IRAQ_GOVERNORATES, type GovernorateCode } from "@scheniders/shared";
import { Switch } from "@scheniders/ui/switch";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { useSaveProductGroup } from "@/hooks/use-offer-builder";
import { MAX_ORDERS_LIMIT, NEW_DRAFT, isConditionalPrice, isDeliveryReward, type OfferDraft, type ProductGroupRow, type RewardKind, type ScopeKind } from "@/lib/offers/builder-model";
import { conditionWords, rewardWords, scopeWords, whenWords } from "@/lib/offers/builder-words";
import { settingsHref } from "@/lib/settings-sections";
import { parseAmount, storePrice, type OfferProduct } from "@/lib/offers/offers-view";
import { cn, formatIQD } from "@/lib/utils";
import { FIELD, PRIMARY_BTN, ProductThumb, QUIET_BTN } from "../offers-ui";
import { ProductSearch } from "../product-search";
import { BasketPreview } from "./basket-preview";
import { OfferTicket, type OfferStep, type TicketFact } from "./offer-ticket";
import { TileDates, TilePhotos, TileTarget } from "./ticket-tiles";
import { ScopeMosaic } from "./scope-mosaic";
import { WhenTimeline } from "./when-timeline";

type Step = OfferStep;

interface Props {
    draft: OfferDraft;
    onChange: (next: OfferDraft) => void;
    products: readonly OfferProduct[];
    names: ReadonlyMap<string, string>;
    groups: readonly ProductGroupRow[];
    readOnly: boolean;
    /** The highest delivery fee the shop charges, for the delivery tiles. */
    deliveryFee: number;
    /** The last stage: what the shop keeps and the save buttons. */
    review: ReactNode;
    /** A new offer starts at step one; a saved one opens on review. */
    startAt: "first" | "review";
    /** The offer's products already at another offer's price: a
     *  conditional discount skips them. */
    skipped: number;
}

type Stage = Step | "review";

/** The middle store price of the shop's products: a typical one-piece order. */
const typicalPrice = (products: readonly OfferProduct[]): number | null => {
    const prices = products
        .map(storePrice)
        .filter((p) => p > 0)
        .sort((a, b) => a - b);
    return prices.length ? prices[Math.floor(prices.length / 2)] : null;
};

const INK_ON = "border-[var(--ink)] bg-[var(--ink)] text-white dark:border-primary dark:bg-primary dark:text-primary-foreground";

/** One choice in a step: a pill. */
function Choice({ on, onClick, icon, children, testId }: { on: boolean; onClick: () => void; icon?: ReactNode; children: ReactNode; testId?: string }) {
    return (
        <button
            type="button"
            onClick={onClick}
            data-testid={testId}
            aria-pressed={on}
            className={cn(
                "inline-flex h-10 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors",
                on ? INK_ON : "border-[var(--card-border)] text-foreground hover:border-[var(--ink)] dark:hover:border-[#EFFF00]",
            )}
        >
            {icon && <span className="[&_svg]:h-4 [&_svg]:w-4">{icon}</span>}
            {children}
        </button>
    );
}

function AmountField({ label, value, onChange, testId, suffix }: { label?: string; value: number | null; onChange: (v: number | null) => void; testId: string; suffix?: string }) {
    const dir = useTextDir();
    return (
        <label className="flex flex-col gap-1.5 text-sm">
            {label && (
                <span className="text-left text-xs font-semibold text-muted" dir={dir}>
                    {label}
                </span>
            )}
            <span className="relative">
                <input
                    inputMode="numeric"
                    value={value === null ? "" : value.toLocaleString("en-US")}
                    onChange={(e) => onChange(e.target.value.trim() === "" ? null : parseAmount(e.target.value))}
                    className={cn(FIELD, "text-base font-bold tabular-nums", suffix && "pr-14")}
                    data-testid={testId}
                />
                {suffix && <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-sm font-semibold text-muted">{suffix}</span>}
            </span>
        </label>
    );
}

/**
 * The offer composer: four numbered step cards (what the shopper gets,
 * what it is on, the condition, when), all open at once in a grid so the
 * whole offer is on one screen. Above them the whole offer reads back as one sentence, the
 * builder Ali picked as the main one, now as a summary line.
 */
export function OfferComposer({ draft, onChange, products, names, groups, readOnly, deliveryFee, review, startAt, skipped }: Props) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const set = (patch: Partial<OfferDraft>) => onChange({ ...draft, ...patch });
    const delivery = isDeliveryReward(draft.rewardKind);
    const conds = conditionWords(draft, t, language === "ar");
    const scope = scopeWords(draft, t, names, groups);
    const reward = rewardWords(draft, t);
    const when = whenWords(draft, t);
    const typical = useMemo(() => typicalPrice(products), [products]);
    const order: Stage[] = ["reward", "scope", "cond", "when", "how", "review"];
    const [current, setStage] = useState<Stage>(startAt === "review" ? "review" : "reward");
    const [reached, setReached] = useState(startAt === "review" ? order.length : 0);
    const at = order.indexOf(current);
    const stepOk: Record<Step, boolean> = {
        reward: draft.rewardKind === "free_delivery" || (draft.rewardValue ?? 0) > 0,
        scope: draft.scopeKind === "store" || (draft.scopeKind === "group" ? !!draft.groupId : draft.productIds.length > 0),
        cond: true,
        when: !(draft.startsOn && draft.endsOn && draft.endsOn < draft.startsOn),
        how: draft.maxOrders === null || (draft.maxOrders >= 1 && draft.maxOrders <= MAX_ORDERS_LIMIT),
    };
    const go = (next: Stage) => {
        const i = order.indexOf(next);
        if (i < 0) return;
        setStage(next);
        setReached((r) => Math.max(r, i));
        const rail = document.getElementById("ob-rail");
        if (rail && rail.getBoundingClientRect().top < 80) rail.scrollIntoView({ behavior: "smooth", block: "start" });
    };
    const jump = (step: Step) => {
        if (order.indexOf(step) <= reached) go(step);
    };

    const imageOf = new Map(products.map((p) => [p.id, p.image_url]));
    const scopeIds = draft.scopeKind === "store" ? products.map((p) => p.id) : draft.scopeKind === "group" ? (groups.find((g) => g.id === draft.groupId)?.product_ids ?? []) : draft.productIds;
    const cond: { big: string; line: string; target: number | null } = draft.minSubtotalIqd
        ? { big: formatIQD(draft.minSubtotalIqd), line: conds.length > 1 ? conds.slice(1).join("، ") : t("ob.f.orMore"), target: draft.minSubtotalIqd }
        : draft.minPieces && draft.minPieces > 1
          ? { big: `${draft.minPieces}+`, line: [t("ob.f.pieces"), ...conds.slice(1)].join("، "), target: null }
          : draft.governorates.length > 0
            ? { big: String(draft.governorates.length), line: conds[0] ?? t("ob.f.govs"), target: null }
            : { big: t("ob.f.anyBig"), line: t("ob.f.anyLine"), target: null };
    const facts: TicketFact[] = [
        {
            step: "scope",
            icon: draft.scopeKind === "store" ? <Store /> : draft.scopeKind === "group" ? <Layers /> : <Package />,
            label: t("ob.f.scope"),
            visual: <TilePhotos images={scopeIds.map((id) => imageOf.get(id))} />,
            line: `${scope} · ${t("ob.f.products", { n: scopeIds.length })}`,
            pending: order.indexOf("scope") > reached ? order.indexOf("scope") + 1 : null,
        },
        {
            step: "cond",
            icon: <ShoppingCart />,
            label: t("ob.f.cond"),
            visual: <TileTarget big={cond.big} typical={typical} target={cond.target} />,
            line: cond.line,
            pending: order.indexOf("cond") > reached ? order.indexOf("cond") + 1 : null,
        },
        {
            step: "when",
            icon: <CalendarDays />,
            label: t("ob.f.when"),
            visual: <TileDates startsOn={draft.startsOn} endsOn={draft.endsOn} />,
            line: when,
            pending: order.indexOf("when") > reached ? order.indexOf("when") + 1 : null,
        },
    ];

    const bodies: Record<Step, ReactNode> = {
        reward: <RewardStep draft={draft} set={set} deliveryFee={deliveryFee} typical={typical} />,
        scope: <ScopePanel draft={draft} set={set} products={products} names={names} groups={groups} />,
        cond: <CondStep draft={draft} set={set} typical={typical} skipped={skipped} />,
        when: <WhenStep draft={draft} set={set} />,
        how: <HowStep draft={draft} set={set} />,
    };
    const titles: Record<Stage, string> = {
        reward: t("ob.p.reward"),
        scope: t("ob.p.scope"),
        cond: t("ob.p.cond"),
        when: t("ob.p.when"),
        how: t("ob.p.how"),
        review: t("ob.g.review"),
    };
    const next = order[at + 1];
    const prev = order[at - 1];
    const ok = current === "review" || stepOk[current];

    return (
        <div className="flex flex-col gap-4">
            <OfferTicket rewardIcon={delivery ? <Truck /> : <Percent />} reward={reward} rewardHint={t(`ob.hint.${draft.rewardKind}`)} facts={facts} onJump={jump} />

            <ol id="ob-rail" className="flex scroll-mt-28 items-center gap-2" data-testid="ob-rail">
                {order.map((st, i) => {
                    const done = i < at || (i <= reached && i !== at && (st === "review" || stepOk[st]));
                    const here = i === at;
                    const open = i <= reached;
                    return (
                        <li key={st} className="flex min-w-0 flex-1 items-center gap-1.5 min-[1400px]:gap-2">
                            <button
                                type="button"
                                disabled={!open}
                                onClick={() => go(st)}
                                className={cn(
                                    "flex min-w-0 flex-1 items-center gap-2 rounded-2xl border px-2.5 py-2.5 text-left transition-colors min-[1400px]:gap-2.5 min-[1400px]:px-3",
                                    here
                                        ? "border-[var(--ink)] bg-[var(--card-bg)] shadow-[0_10px_24px_-18px_rgba(30,30,30,0.6)] dark:border-[#EFFF00]"
                                        : open
                                          ? "border-transparent hover:bg-[var(--card-bg)]"
                                          : "cursor-default border-transparent",
                                )}
                                data-testid={`ob-rail-${st}`}
                                aria-current={here ? "step" : undefined}
                            >
                                <span
                                    className={cn(
                                        "grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-black tabular-nums transition-colors",
                                        here
                                            ? "bg-[#EFFF00] text-[#1E1E1E] ring-2 ring-[var(--ink)]"
                                            : done
                                              ? "bg-[var(--ink)] text-[#EFFF00] dark:bg-[#EFFF00] dark:text-[#1E1E1E]"
                                              : "bg-[var(--card-border)] text-muted",
                                    )}
                                >
                                    {done && !here ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : i + 1}
                                </span>
                                <span className={cn("truncate text-sm", here ? "font-bold" : "font-semibold text-muted")} dir={dir}>
                                    {t(`ob.g.${st}`)}
                                </span>
                            </button>
                            {i < order.length - 1 && (
                                <span aria-hidden="true" className={cn("h-0.5 w-3 shrink-0 rounded-full min-[1400px]:w-6", i < at ? "bg-[var(--ink)] dark:bg-[#EFFF00]" : "bg-[var(--card-border)]")} />
                            )}
                        </li>
                    );
                })}
            </ol>

            <section
                key={current}
                className="flex flex-col rounded-[28px] border border-[var(--card-border)] bg-[var(--card-bg)] shadow-[0_24px_48px_-40px_rgba(30,30,30,0.5)] animate-in fade-in slide-in-from-bottom-2 duration-300"
                id={`ob-step-${current}`}
                data-testid={`ob-step-${current}`}
            >
                <header className="flex flex-col gap-1.5 px-7 pt-6" data-testid={`ob-slot-${current}`}>
                    <div className="flex items-center gap-3">
                        <span
                            className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[#EFFF00] text-sm font-black tabular-nums text-[#1E1E1E] ring-2 ring-[var(--ink)]"
                            title={t("ob.g.stepOf", { n: at + 1, total: order.length })}
                        >
                            {at + 1}
                        </span>
                        <h2 className="text-left text-[26px] font-black tracking-[-0.02em]" dir={dir}>
                            {titles[current]}
                        </h2>
                    </div>
                    <p className="max-w-2xl text-left text-sm leading-6 text-muted" dir={dir} data-testid="ob-guide">
                        {t(`ob.guide.${current}`)}
                    </p>
                </header>
                <fieldset disabled={readOnly} className="px-7 pb-6 pt-5" data-testid={`ob-panel-${current}`}>
                    {current === "review" ? review : bodies[current]}
                </fieldset>
                {current !== "review" && (
                    <footer className="sticky bottom-0 z-10 flex items-center justify-end gap-2 rounded-b-[28px] border-t border-[var(--card-border)] bg-[var(--card-bg)]/95 px-7 py-4 backdrop-blur">
                        {prev && (
                            <button type="button" className={QUIET_BTN} onClick={() => go(prev)} data-testid="ob-back">
                                {t("ob.g.back")}
                            </button>
                        )}
                        {next && (
                            <button type="button" className={cn(PRIMARY_BTN, "min-w-40 justify-center")} disabled={!ok} onClick={() => go(next)} data-testid="ob-next">
                                {next === "review" ? t("ob.g.toReview") : t("ob.g.next")}
                            </button>
                        )}
                    </footer>
                )}
            </section>
        </div>
    );
}

const REWARD_KINDS: Array<{ k: RewardKind; icon: ReactNode }> = [
    { k: "free_delivery", icon: <Truck /> },
    { k: "delivery_fee", icon: <Truck /> },
    { k: "percent", icon: <Percent /> },
    { k: "amount", icon: <Tag /> },
    { k: "fixed_price", icon: <Tag /> },
    { k: "order_amount", icon: <Ticket /> },
];

const PRESETS: Partial<Record<RewardKind, number[]>> = {
    percent: [5, 10, 15, 20, 25],
    amount: [1_000, 2_000, 3_000, 5_000],
    delivery_fee: [1_000, 2_000, 3_000],
    order_amount: [3_000, 5_000, 10_000],
};

const MINUS = "\u2212";
const down250 = (v: number): number => Math.max(250, Math.floor(v / 250) * 250);

/** The value a reward tile starts with: what its big number shows, taken
 *  from the shop's own delivery fee and prices. Free delivery has none. */
function startValue(k: RewardKind, deliveryFee: number, typical: number | null): number | null {
    switch (k) {
        case "free_delivery":
            return null;
        case "delivery_fee":
            return deliveryFee > 0 ? down250(deliveryFee / 2) : 2_000;
        case "percent":
            return 10;
        case "amount":
            return 2_000;
        case "order_amount":
            return 5_000;
        case "fixed_price":
            return typical ? down250(typical * 0.85) : 20_000;
    }
}

/** The big number on a reward tile: the chosen value on the picked tile, the
 *  starting value on the rest. */
function rewardFigure(k: RewardKind, value: number | null, deliveryFee: number, typical: number | null): { big: string; was: string | null } {
    const fee = deliveryFee > 0 ? formatIQD(deliveryFee) : null;
    const v = value ?? startValue(k, deliveryFee, typical) ?? 0;
    switch (k) {
        case "free_delivery":
            return { big: formatIQD(0), was: fee };
        case "delivery_fee":
            return { big: formatIQD(v), was: fee };
        case "percent":
            return { big: `${MINUS}${v}%`, was: null };
        case "amount":
        case "order_amount":
            return { big: `${MINUS}${v.toLocaleString("en-US")}`, was: null };
        case "fixed_price":
            return { big: formatIQD(v), was: typical ? formatIQD(typical) : null };
    }
}

function RewardStep({ draft, set, deliveryFee, typical }: { draft: OfferDraft; set: (p: Partial<OfferDraft>) => void; deliveryFee: number; typical: number | null }) {
    // Free delivery is the pick, unless the store already delivers free.
    const recommended: RewardKind = deliveryFee > 0 ? "free_delivery" : "percent";
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const presets = PRESETS[draft.rewardKind];
    return (
        <div className="flex flex-col gap-5">
            <div className="grid grid-cols-3 gap-3 min-[1500px]:grid-cols-6">
                {REWARD_KINDS.map(({ k, icon }) => {
                    const on = draft.rewardKind === k;
                    const fig = rewardFigure(k, on ? draft.rewardValue : null, deliveryFee, typical);
                    return (
                        <button
                            key={k}
                            type="button"
                            aria-pressed={on}
                            data-testid={`ob-reward-${k}`}
                            onClick={() =>
                                set({
                                    rewardKind: k,
                                    // The tile's own number becomes the value, so the ticket, the
                                    // phone and the Next button agree with what the tile shows.
                                    rewardValue: k === draft.rewardKind ? draft.rewardValue : startValue(k, deliveryFee, typical),
                                    // Free delivery starts from an amount; a discount starts
                                    // with no condition, the product's own price on every page.
                                    ...(isDeliveryReward(k) !== isDeliveryReward(draft.rewardKind)
                                        ? { minSubtotalIqd: isDeliveryReward(k) ? NEW_DRAFT.minSubtotalIqd : null, minPieces: null, governorates: [] }
                                        : {}),
                                    // One sum off the whole order needs a code or a link to open it.
                                    ...(k === "order_amount" ? { access: "key" } : {}),
                                })
                            }
                            className={cn(
                                "@container group relative flex min-h-[172px] flex-col items-start gap-3 overflow-hidden rounded-[20px] border p-4 text-left transition-[border-color,transform,box-shadow,background-color] duration-200 hover:-translate-y-0.5 hover:shadow-[0_20px_40px_-28px_rgba(18,18,18,0.6)]",
                                on
                                    ? "border-[var(--ink)] bg-[#EFFF00] text-[#1E1E1E] shadow-[0_18px_36px_-26px_rgba(30,30,30,0.55)] ring-1 ring-[var(--ink)]"
                                    : "border-[var(--card-border)] hover:border-[var(--ink)]",
                            )}
                        >
                            {on && (
                                <span
                                    aria-hidden="true"
                                    className="pointer-events-none absolute inset-0"
                                    style={{ backgroundImage: "repeating-linear-gradient(135deg, rgba(30,30,30,0.05) 0 2px, transparent 2px 14px)" }}
                                />
                            )}
                            <span className="relative flex w-full items-center justify-between">
                                <span className={cn("grid h-9 w-9 place-items-center rounded-xl [&_svg]:h-4 [&_svg]:w-4", on ? "bg-[#1E1E1E] text-[#EFFF00]" : "bg-[var(--card-border)]/60")}>
                                    {icon}
                                </span>
                                {on ? (
                                    <span className="grid h-6 w-6 place-items-center rounded-full bg-[#1E1E1E] text-[#EFFF00] animate-in zoom-in-50">
                                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                    </span>
                                ) : (
                                    k === recommended && (
                                        <span className="rounded-full bg-[#EFFF00] px-2 py-0.5 text-[11px] font-bold text-[#1E1E1E]" data-testid="ob-recommended">
                                            {t("ob.g.recommended")}
                                        </span>
                                    )
                                )}
                            </span>
                            <span className="relative flex flex-col gap-1">
                                {fig.was && <s className={cn("text-xs tabular-nums", on ? "text-[#1E1E1E]/45" : "text-muted")}>{fig.was}</s>}
                                <span
                                    className={cn(
                                        "whitespace-nowrap text-[18px] font-black leading-none tracking-[-0.03em] tabular-nums @[120px]:text-[24px]",
                                        on ? "text-[#1E1E1E]" : "text-foreground/75",
                                    )}
                                    data-testid={`ob-fig-${k}`}
                                >
                                    {fig.big}
                                </span>
                            </span>
                            <span className="relative mt-auto flex flex-col gap-0.5">
                                <span className="text-sm font-bold" dir={dir}>
                                    {t(`ob.p.kind.${k}`)}
                                </span>
                                <span className={cn("text-[11px] leading-4", on ? "text-[#1E1E1E]/65" : "text-muted")} dir={dir}>
                                    {t(`ob.hint.${k}`)}
                                </span>
                            </span>
                        </button>
                    );
                })}
            </div>
            {draft.rewardKind !== "free_delivery" && (
                <div className="flex flex-wrap items-end gap-4">
                    <div className="w-56">
                        <AmountField
                            label={t(`ob.p.value.${draft.rewardKind}`)}
                            value={draft.rewardValue}
                            onChange={(v) => set({ rewardValue: v })}
                            testId="ob-reward-value"
                            suffix={draft.rewardKind === "percent" ? "%" : language === "ar" ? "د.ع" : "IQD"}
                        />
                    </div>
                    {presets && (
                        <div className="flex flex-wrap gap-1.5 pb-1">
                            {presets.map((v) => (
                                <button
                                    key={v}
                                    type="button"
                                    onClick={() => set({ rewardValue: v })}
                                    className={cn("h-9 rounded-full border px-3 text-sm font-semibold tabular-nums", draft.rewardValue === v ? INK_ON : "border-[var(--card-border)]")}
                                >
                                    {draft.rewardKind === "percent" ? `${v}%` : formatIQD(v)}
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            )}
            {isDeliveryReward(draft.rewardKind) && deliveryFee === 0 && (
                <div className="flex items-center gap-3 rounded-2xl border border-[#F2C94C]/60 bg-[#FFF7D6] px-4 py-3 text-[#6B4E00] dark:bg-[#3A3000] dark:text-[#FFE58A]" data-testid="ob-fee-zero">
                    <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <p className="flex-1 text-left text-sm" dir={dir}>
                        {t("ob.feeZero")}
                    </p>
                    <Link href={settingsHref("delivery-fees")} className="shrink-0 rounded-full bg-[#121212] px-3 py-1.5 text-xs font-bold text-white dark:bg-primary dark:text-primary-foreground">
                        {t("ob.feeZeroCta")}
                    </Link>
                </div>
            )}
            {!isDeliveryReward(draft.rewardKind) && (
                <p className="text-left text-xs text-muted" dir={dir}>
                    {t("ob.p.rounding")}
                </p>
            )}
        </div>
    );
}

/** A condition that can be switched on, with its field under it. */
function CondCard({
    icon,
    title,
    on,
    onToggle,
    children,
    testId,
    wide = false,
}: {
    icon: ReactNode;
    title: string;
    on: boolean;
    onToggle: (on: boolean) => void;
    children: ReactNode;
    testId: string;
    /** Takes the whole row (the governorates list needs the room). */
    wide?: boolean;
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <div
            className={cn(
                "flex flex-col gap-3 rounded-2xl border p-4 transition-colors",
                wide && "col-span-2",
                on ? "border-[var(--ink)] bg-[var(--card-bg)] dark:border-[#EFFF00]/60" : "border-[var(--card-border)]",
            )}
            data-testid={testId}
        >
            <div className="flex items-center gap-3">
                <span
                    className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-lg transition-colors [&_svg]:h-4 [&_svg]:w-4", on ? "bg-[#EFFF00] text-[#1E1E1E]" : "bg-[var(--card-border)]/60")}
                >
                    {icon}
                </span>
                <span className="min-w-0 flex-1 truncate text-left text-sm font-bold" dir={dir}>
                    {title}
                </span>
                {!on && <span className="text-xs text-muted">{t("ob.cond.off")}</span>}
                <Switch checked={on} onCheckedChange={onToggle} aria-label={title} />
            </div>
            {on && children}
        </div>
    );
}

function CondStep({ draft, set, typical, skipped }: { draft: OfferDraft; set: (p: Partial<OfferDraft>) => void; typical: number | null; skipped: number }) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const discount = !isDeliveryReward(draft.rewardKind);
    const conditional = isConditionalPrice(draft);
    const [govsOn, setGovsOn] = useState(draft.governorates.length > 0);
    const toggleGov = (code: GovernorateCode) =>
        set({
            governorates: draft.governorates.includes(code) ? draft.governorates.filter((c) => c !== code) : [...draft.governorates, code],
        });
    return (
        <div className="flex flex-col gap-3">
            <div className="grid grid-cols-2 items-start gap-3">
                <CondCard
                    icon={<ShoppingCart />}
                    title={t("ob.cond.subtotalTitle")}
                    on={draft.minSubtotalIqd !== null}
                    onToggle={(on) => set({ minSubtotalIqd: on ? 50_000 : null })}
                    testId="ob-cond-subtotal-card"
                >
                    <AmountField value={draft.minSubtotalIqd} onChange={(v) => set({ minSubtotalIqd: v })} testId="ob-cond-subtotal" suffix={language === "ar" ? "د.ع" : "IQD"} />
                    <BasketPreview threshold={draft.minSubtotalIqd} typical={typical} />
                </CondCard>
                <CondCard icon={<Boxes />} title={t("ob.cond.piecesTitle")} on={draft.minPieces !== null} onToggle={(on) => set({ minPieces: on ? 2 : null })} testId="ob-cond-pieces-card">
                    <AmountField value={draft.minPieces} onChange={(v) => set({ minPieces: v })} testId="ob-cond-pieces" />
                </CondCard>
                <CondCard
                    wide
                    icon={<MapPin />}
                    title={t("ob.cond.govsTitle")}
                    on={govsOn}
                    onToggle={(on) => {
                        setGovsOn(on);
                        if (!on) set({ governorates: [] });
                    }}
                    testId="ob-cond-govs-card"
                >
                    <div className="flex flex-wrap gap-1.5">
                        {IRAQ_GOVERNORATES.map((g) => (
                            <button
                                key={g.code}
                                type="button"
                                onClick={() => toggleGov(g.code)}
                                aria-pressed={draft.governorates.includes(g.code)}
                                className={cn("h-8 rounded-full border px-3 text-xs font-semibold", draft.governorates.includes(g.code) ? INK_ON : "border-[var(--card-border)] text-foreground")}
                            >
                                {language === "ar" ? g.name : g.name_en}
                            </button>
                        ))}
                    </div>
                </CondCard>
            </div>
            {discount && (
                <p className="flex items-center gap-2 rounded-xl bg-[var(--background-soft)] px-3 py-2.5 text-left text-xs text-muted" dir={dir} data-testid="ob-cond-where">
                    <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {t(conditional ? "ob.cond.inCart" : "ob.cond.onPage")}
                </p>
            )}
            {conditional && skipped > 0 && (
                <p
                    className="flex items-center gap-3 rounded-2xl border border-[#F2C94C]/60 bg-[#FFF7D6] px-4 py-3 text-left text-sm text-[#6B4E00] dark:bg-[#3A3000] dark:text-[#FFE58A]"
                    dir={dir}
                    data-testid="ob-cond-skipped"
                >
                    <Info className="h-4 w-4 shrink-0" aria-hidden="true" />
                    {t("ob.cond.skipped", { n: skipped })}
                </p>
            )}
        </div>
    );
}

/** A Baghdad day, yyyy-mm-dd, some days from today. */
const baghdadDayIn = (days: number): string => new Date(Date.now() + 3 * 3_600_000 + days * 86_400_000).toISOString().slice(0, 10);
const baghdadMonthEnd = (): string => {
    const today = new Date(Date.now() + 3 * 3_600_000);
    return new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() + 1, 0)).toISOString().slice(0, 10);
};

function WhenStep({ draft, set }: { draft: OfferDraft; set: (p: Partial<OfferDraft>) => void }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const quick: Array<{ key: string; end: string | null }> = [
        { key: "ob.when.forever", end: null },
        { key: "ob.when.week", end: baghdadDayIn(6) },
        { key: "ob.when.month", end: baghdadMonthEnd() },
    ];
    return (
        <div className="flex flex-col gap-4">
            <div className="flex flex-wrap gap-2">
                {quick.map((q) => (
                    <Choice key={q.key} on={!draft.startsOn && draft.endsOn === q.end} onClick={() => set({ startsOn: null, endsOn: q.end })}>
                        {t(q.key)}
                    </Choice>
                ))}
            </div>
            <WhenTimeline startsOn={draft.startsOn} endsOn={draft.endsOn} />
            <div className="grid grid-cols-2 gap-3">
                {(["startsOn", "endsOn"] as const).map((key) => (
                    <label key={key} className="flex flex-col gap-1.5 text-sm">
                        <span className="flex items-center justify-between">
                            <span className="text-left text-xs font-semibold text-muted" dir={dir}>
                                {t(key === "startsOn" ? "ob.p.from" : "ob.p.until")}
                            </span>
                            {draft[key] && (
                                <button type="button" onClick={() => set({ [key]: null })} className="text-xs text-muted underline">
                                    {t("ob.p.clear")}
                                </button>
                            )}
                        </span>
                        <input type="date" value={draft[key] ?? ""} onChange={(e) => set({ [key]: e.target.value || null })} className={FIELD} data-testid={`ob-when-${key}`} />
                    </label>
                ))}
            </div>
        </div>
    );
}

/** How the shopper gets it (by itself, or with a code or a link) and how many
 *  times. A cancelled order gives its place back (the database counts). */
function HowStep({ draft, set }: { draft: OfferDraft; set: (p: Partial<OfferDraft>) => void }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const onlyKey = draft.rewardKind === "order_amount";
    const ways = [
        { access: "auto", icon: <Sparkles /> },
        { access: "key", icon: <Ticket /> },
    ] as const;
    return (
        <div className="flex flex-col gap-5">
            <div className="grid grid-cols-2 gap-3">
                {ways.map(({ access, icon }) => {
                    const on = draft.access === access;
                    return (
                        <button
                            key={access}
                            type="button"
                            aria-pressed={on}
                            disabled={access === "auto" && onlyKey}
                            onClick={() => set({ access })}
                            data-testid={`ob-access-${access}`}
                            className={cn(
                                "flex min-h-[116px] flex-col items-start gap-3 rounded-[20px] border p-4 text-left transition-colors disabled:opacity-45",
                                on ? "border-[var(--ink)] bg-[#EFFF00] text-[#1E1E1E] ring-1 ring-[var(--ink)]" : "border-[var(--card-border)] hover:border-[var(--ink)]",
                            )}
                        >
                            <span className={cn("grid h-9 w-9 place-items-center rounded-xl [&_svg]:h-4 [&_svg]:w-4", on ? "bg-[#1E1E1E] text-[#EFFF00]" : "bg-[var(--card-border)]/60")}>{icon}</span>
                            <span className="flex flex-col gap-0.5">
                                <span className="text-sm font-bold" dir={dir}>
                                    {t(`ob.how.${access}`)}
                                </span>
                                <span className={cn("text-xs leading-5", on ? "text-[#1E1E1E]/65" : "text-muted")} dir={dir}>
                                    {t(access === "auto" && onlyKey ? "ob.how.autoNo" : `ob.how.${access}Hint`)}
                                </span>
                            </span>
                        </button>
                    );
                })}
            </div>
            <div className="grid grid-cols-2 items-start gap-3">
                <CondCard
                    icon={<Hash />}
                    title={t("ob.how.max")}
                    on={draft.maxOrders !== null}
                    onToggle={(on) => set({ maxOrders: on ? 100 : null, showLeft: false })}
                    testId="ob-max-orders-card"
                >
                    <AmountField value={draft.maxOrders} onChange={(v) => set({ maxOrders: v ?? 0 })} testId="ob-max-orders" />
                    <label className="flex items-center justify-between gap-3 text-sm font-semibold">
                        <span dir={dir}>{t("ob.how.showLeft")}</span>
                        <Switch checked={draft.showLeft} onCheckedChange={(on) => set({ showLeft: on })} data-testid="ob-show-left" />
                    </label>
                </CondCard>
                <CondCard icon={<Smartphone />} title={t("ob.how.once")} on={draft.oncePerPhone} onToggle={(on) => set({ oncePerPhone: on })} testId="ob-once-card">
                    <p className="text-left text-xs text-muted" dir={dir}>
                        {t("ob.how.onceHint")}
                    </p>
                </CondCard>
            </div>
        </div>
    );
}

/** What the offer is on: the whole store, a saved group, or chosen products. */
function ScopePanel({
    draft,
    set,
    products,
    names,
    groups,
}: {
    draft: OfferDraft;
    set: (p: Partial<OfferDraft>) => void;
    products: readonly OfferProduct[];
    names: ReadonlyMap<string, string>;
    groups: readonly ProductGroupRow[];
}) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const [searching, setSearching] = useState(false);
    const [making, setMaking] = useState<{ name: string; ids: string[] } | null>(null);
    const [pickingForGroup, setPickingForGroup] = useState(false);
    const saveGroup = useSaveProductGroup();
    const kinds: Array<{ k: ScopeKind; icon: ReactNode }> = [
        { k: "store", icon: <Store /> },
        { k: "group", icon: <Layers /> },
        { k: "products", icon: <Package /> },
    ];
    const byId = new Map(products.map((p) => [p.id, p]));
    const picked = groups.find((g) => g.id === draft.groupId) ?? null;
    return (
        <div className="flex flex-col gap-4">
            <div className="flex flex-wrap gap-2">
                {kinds.map(({ k, icon }) => (
                    <Choice key={k} on={draft.scopeKind === k} onClick={() => set({ scopeKind: k })} icon={icon} testId={`ob-scope-${k}`}>
                        {t(`ob.p.${k}`)}
                    </Choice>
                ))}
            </div>
            {draft.scopeKind === "store" && products.length > 0 && <ScopeMosaic images={products.map((p) => p.image_url)} label={t("ob.scope.allIn", { n: products.length })} />}
            {draft.scopeKind === "group" && picked && (
                <ScopeMosaic images={(picked.product_ids ?? []).map((id) => byId.get(id)?.image_url)} label={t("ob.scope.groupIn", { n: picked.product_ids?.length ?? 0 })} />
            )}
            {draft.scopeKind === "products" && (
                <div className="flex flex-col gap-2">
                    <div className="flex flex-wrap gap-2">
                        {draft.productIds.map((id) => (
                            <span key={id} className="inline-flex items-center gap-2 rounded-2xl border border-[var(--card-border)] py-1 pl-1 pr-2 text-sm">
                                <ProductThumb src={byId.get(id)?.image_url} size={28} />
                                <span dir="auto">{names.get(id) ?? "…"}</span>
                                <button
                                    type="button"
                                    onClick={() =>
                                        set({
                                            productIds: draft.productIds.filter((x) => x !== id),
                                        })
                                    }
                                    className="text-muted hover:text-foreground"
                                    aria-label={t("ob.p.clear")}
                                >
                                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                                </button>
                            </span>
                        ))}
                        {!searching && (
                            <button type="button" onClick={() => setSearching(true)} className={cn(QUIET_BTN, "h-9 rounded-xl px-3")} data-testid="ob-add-product">
                                <Plus className="h-4 w-4" aria-hidden="true" />
                                {t("ob.p.addProduct")}
                            </button>
                        )}
                    </div>
                    {searching && (
                        <ProductSearch
                            products={products}
                            excludeIds={new Set(draft.productIds)}
                            onPickProduct={(id) => {
                                set({ productIds: [...draft.productIds, id] });
                                setSearching(false);
                            }}
                            onClose={() => setSearching(false)}
                        />
                    )}
                </div>
            )}
            {draft.scopeKind === "group" && (
                <div className="flex flex-col gap-3">
                    {groups.length === 0 && !making && (
                        <p className="text-left text-sm text-muted" dir={dir}>
                            {t("ob.p.noGroups")}
                        </p>
                    )}
                    <div className="flex flex-wrap gap-2">
                        {groups.map((g) => (
                            <Choice key={g.id} on={draft.groupId === g.id} onClick={() => set({ groupId: g.id })} icon={<Layers />} testId="ob-group">
                                <span dir="auto">{g.name}</span>
                                <span className="text-xs opacity-60">{t("ob.p.groupCount", { n: g.product_ids?.length ?? 0 })}</span>
                            </Choice>
                        ))}
                        {!making && (
                            <button type="button" onClick={() => setMaking({ name: "", ids: [] })} className={cn(QUIET_BTN, "h-10 px-4")} data-testid="ob-new-group">
                                <Plus className="h-4 w-4" aria-hidden="true" />
                                {t("ob.p.newGroup")}
                            </button>
                        )}
                    </div>
                    {making && (
                        <div className="flex flex-col gap-3 rounded-2xl border border-[var(--card-border)] p-3" data-testid="ob-group-maker">
                            <input
                                value={making.name}
                                onChange={(e) => setMaking({ ...making, name: e.target.value })}
                                placeholder={t("ob.p.groupName")}
                                className={FIELD}
                                dir="auto"
                                data-testid="ob-group-name"
                            />
                            <div className="flex flex-wrap gap-2">
                                {making.ids.map((id) => (
                                    <span key={id} className="inline-flex items-center gap-2 rounded-2xl border border-[var(--card-border)] py-1 pl-1 pr-2 text-sm">
                                        <ProductThumb src={byId.get(id)?.image_url} size={24} />
                                        <span dir="auto">{names.get(id) ?? "…"}</span>
                                        <button
                                            type="button"
                                            onClick={() =>
                                                setMaking({
                                                    ...making,
                                                    ids: making.ids.filter((x) => x !== id),
                                                })
                                            }
                                            className="text-muted hover:text-foreground"
                                            aria-label={t("ob.p.clear")}
                                        >
                                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                                        </button>
                                    </span>
                                ))}
                                {!pickingForGroup && (
                                    <button type="button" onClick={() => setPickingForGroup(true)} className={cn(QUIET_BTN, "h-9 rounded-xl px-3")}>
                                        <Plus className="h-4 w-4" aria-hidden="true" />
                                        {t("ob.p.addProduct")}
                                    </button>
                                )}
                            </div>
                            {pickingForGroup && (
                                <ProductSearch
                                    products={products}
                                    excludeIds={new Set(making.ids)}
                                    onPickProduct={(id) => setMaking({ ...making, ids: [...making.ids, id] })}
                                    onClose={() => setPickingForGroup(false)}
                                />
                            )}
                            <div className="flex gap-2">
                                <button
                                    type="button"
                                    className={PRIMARY_BTN}
                                    disabled={!making.name.trim() || making.ids.length === 0 || saveGroup.isPending}
                                    data-testid="ob-group-save"
                                    onClick={() =>
                                        saveGroup.mutate(
                                            { id: null, name: making.name, productIds: making.ids },
                                            {
                                                onSuccess: (id) => {
                                                    set({ groupId: id });
                                                    setMaking(null);
                                                    setPickingForGroup(false);
                                                    toast({ title: t("ob.p.groupSaved") });
                                                },
                                                onError: () =>
                                                    toast({
                                                        title: t("ob.saveFailed"),
                                                        variant: "error",
                                                    }),
                                            },
                                        )
                                    }
                                >
                                    {t("ob.p.groupSave")}
                                </button>
                                <button type="button" className={QUIET_BTN} onClick={() => setMaking(null)}>
                                    {t("ob.p.clear")}
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
