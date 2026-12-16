"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { CalendarDays, Check, Info, Layers, Lock, MapPin, Package, Percent, Plus, ShoppingCart, Store, Tag, Truck, X, Boxes } from "lucide-react";
import Link from "next/link";
import { IRAQ_GOVERNORATES, type GovernorateCode } from "@scheniders/shared";
import { Switch } from "@scheniders/ui/switch";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { useSaveProductGroup } from "@/hooks/use-offer-builder";
import { isDeliveryReward, type OfferDraft, type ProductGroupRow, type RewardKind, type ScopeKind } from "@/lib/offers/builder-model";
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
}

/** The middle store price of the shop's products: a typical one-piece order. */
const typicalPrice = (products: readonly OfferProduct[]): number | null => {
    const prices = products
        .map(storePrice)
        .filter((p) => p > 0)
        .sort((a, b) => a - b);
    return prices.length ? prices[Math.floor(prices.length / 2)] : null;
};

const INK_ON = "border-[var(--ink)] bg-[var(--ink)] text-white dark:border-[#EFFF00] dark:bg-[#EFFF00] dark:text-[#121212]";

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
export function OfferComposer({ draft, onChange, products, names, groups, readOnly, deliveryFee }: Props) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const set = (patch: Partial<OfferDraft>) => onChange({ ...draft, ...patch });
    const delivery = isDeliveryReward(draft.rewardKind);
    const conds = delivery ? conditionWords(draft, t, language === "ar") : [];
    const scope = scopeWords(draft, t, names, groups);
    const reward = rewardWords(draft, t);
    const when = whenWords(draft, t);
    const typical = useMemo(() => typicalPrice(products), [products]);
    const [flash, setFlash] = useState<Step | null>(null);
    useEffect(() => {
        if (!flash) return;
        const id = window.setTimeout(() => setFlash(null), 1200);
        return () => window.clearTimeout(id);
    }, [flash]);
    const jump = (step: Step) => {
        document.getElementById(`ob-step-${step}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
        setFlash(step);
    };

    const imageOf = new Map(products.map((p) => [p.id, p.image_url]));
    const scopeIds = draft.scopeKind === "store" ? products.map((p) => p.id) : draft.scopeKind === "group" ? (groups.find((g) => g.id === draft.groupId)?.product_ids ?? []) : draft.productIds;
    const cond: { big: string; line: string; target: number | null } = !delivery
        ? { big: t("ob.f.anyBig"), line: t("ob.f.anyLine"), target: null }
        : draft.minSubtotalIqd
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
        },
        {
            step: "cond",
            icon: <ShoppingCart />,
            label: t("ob.f.cond"),
            visual: <TileTarget big={cond.big} typical={typical} target={cond.target} />,
            line: cond.line,
        },
        { step: "when", icon: <CalendarDays />, label: t("ob.f.when"), visual: <TileDates startsOn={draft.startsOn} endsOn={draft.endsOn} />, line: when },
    ];

    const steps: Array<{
        id: Step;
        icon: ReactNode;
        title: string;
        body: ReactNode;
    }> = [
        {
            id: "reward",
            icon: delivery ? <Truck /> : <Percent />,
            title: t("ob.p.reward"),
            body: <RewardStep draft={draft} set={set} deliveryFee={deliveryFee} typical={typical} />,
        },
        {
            id: "scope",
            icon: draft.scopeKind === "store" ? <Store /> : draft.scopeKind === "group" ? <Layers /> : <Package />,
            title: t("ob.p.scope"),
            body: <ScopePanel draft={draft} set={set} products={products} names={names} groups={groups} />,
        },
        {
            id: "when",
            icon: <CalendarDays />,
            title: t("ob.p.when"),
            body: <WhenStep draft={draft} set={set} />,
        },
        {
            id: "cond",
            icon: delivery ? <ShoppingCart /> : <Lock />,
            title: t("ob.p.cond"),
            body: delivery ? (
                <CondStep draft={draft} set={set} typical={typical} />
            ) : (
                <p className="text-left text-sm text-muted" dir={dir} data-testid="ob-cond-soon">
                    {t("ob.cond.priceSoon")}
                </p>
            ),
        },
    ];

    return (
        <div className="flex flex-col gap-5">
            <OfferTicket rewardIcon={delivery ? <Truck /> : <Percent />} reward={reward} rewardHint={t(`ob.hint.${draft.rewardKind}`)} facts={facts} onJump={jump} />

            <div className="grid grid-cols-2 gap-4">
                {steps.map((s, idx) => (
                    <section
                        key={s.id}
                        className={cn(
                            "flex flex-col rounded-[24px] border border-[var(--card-border)] bg-[var(--card-bg)] shadow-[0_1px_0_rgba(18,18,18,0.03)] transition-[box-shadow,border-color] duration-300 animate-in fade-in slide-in-from-bottom-1 hover:shadow-[0_22px_44px_-34px_rgba(18,18,18,0.45)]",
                            flash === s.id && "border-[var(--ink)] ring-4 ring-[#EFFF00]/70 dark:border-[#EFFF00]",
                            (s.id === "reward" || s.id === "cond") && "col-span-2",
                        )}
                        style={{
                            animationDelay: `${idx * 40}ms`,
                            animationFillMode: "both",
                        }}
                        id={`ob-step-${s.id}`}
                        data-testid={`ob-step-${s.id}`}
                    >
                        <header className="flex items-center gap-3 px-5 pt-5" data-testid={`ob-slot-${s.id}`}>
                            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-[var(--ink)] text-xs font-black tabular-nums text-[#EFFF00] shadow-[0_0_0_4px_rgba(239,255,0,0.35)] dark:bg-[#EFFF00] dark:text-[#121212]">
                                {idx + 1}
                            </span>
                            <span className="flex-1 text-left text-[15px] font-bold" dir={dir}>
                                {s.title}
                            </span>
                            <span className="grid h-8 w-8 place-items-center rounded-xl bg-[var(--card-border)]/50 text-muted [&_svg]:h-4 [&_svg]:w-4" aria-hidden="true">
                                {s.icon}
                            </span>
                        </header>
                        <fieldset disabled={readOnly} className="flex-1 px-5 pb-5 pt-4" data-testid={`ob-panel-${s.id}`}>
                            {s.body}
                        </fieldset>
                    </section>
                ))}
            </div>
        </div>
    );
}

const REWARD_KINDS: Array<{ k: RewardKind; icon: ReactNode }> = [
    { k: "free_delivery", icon: <Truck /> },
    { k: "delivery_fee", icon: <Truck /> },
    { k: "percent", icon: <Percent /> },
    { k: "amount", icon: <Tag /> },
    { k: "fixed_price", icon: <Tag /> },
];

const PRESETS: Partial<Record<RewardKind, number[]>> = {
    percent: [5, 10, 15, 20, 25],
    amount: [1_000, 2_000, 3_000, 5_000],
    delivery_fee: [1_000, 2_000, 3_000],
};

const MINUS = "\u2212";
const down250 = (v: number): number => Math.max(250, Math.floor(v / 250) * 250);

/** The big number on a reward tile: the chosen value on the picked tile, a
 *  sample from the shop's own prices on the rest. */
function rewardFigure(k: RewardKind, value: number | null, deliveryFee: number, typical: number | null): { big: string; was: string | null } {
    const fee = deliveryFee > 0 ? formatIQD(deliveryFee) : null;
    switch (k) {
        case "free_delivery":
            return { big: formatIQD(0), was: fee };
        case "delivery_fee":
            return { big: formatIQD(value ?? (deliveryFee > 0 ? down250(deliveryFee / 2) : 2_000)), was: fee };
        case "percent":
            return { big: `${MINUS}${value ?? 10}%`, was: null };
        case "amount":
            return { big: `${MINUS}${(value ?? 2_000).toLocaleString("en-US")}`, was: null };
        case "fixed_price":
            return { big: formatIQD(value ?? (typical ? down250(typical * 0.85) : 20_000)), was: typical ? formatIQD(typical) : null };
    }
}

function RewardStep({ draft, set, deliveryFee, typical }: { draft: OfferDraft; set: (p: Partial<OfferDraft>) => void; deliveryFee: number; typical: number | null }) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const presets = PRESETS[draft.rewardKind];
    return (
        <div className="flex flex-col gap-5">
            <div className="grid grid-cols-5 gap-3">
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
                                    rewardValue: k === draft.rewardKind ? draft.rewardValue : k === "percent" ? 10 : null,
                                })
                            }
                            className={cn(
                                "group relative flex min-h-[184px] flex-col items-start gap-3 overflow-hidden rounded-[20px] border p-4 text-left transition-[border-color,transform,box-shadow,background-color] duration-200 hover:-translate-y-0.5 hover:shadow-[0_20px_40px_-28px_rgba(18,18,18,0.6)]",
                                on ? "border-[var(--ink)] bg-[var(--ink)] text-white dark:border-[#EFFF00]" : "border-[var(--card-border)] hover:border-[var(--ink)]",
                            )}
                        >
                            {on && <span aria-hidden="true" className="pointer-events-none absolute -right-12 -top-12 h-32 w-32 rounded-full bg-[#EFFF00]/25 blur-2xl" />}
                            <span className="relative flex w-full items-center justify-between">
                                <span className={cn("grid h-9 w-9 place-items-center rounded-xl [&_svg]:h-4 [&_svg]:w-4", on ? "bg-[#EFFF00] text-[#121212]" : "bg-[var(--card-border)]/60")}>
                                    {icon}
                                </span>
                                {on && (
                                    <span className="grid h-6 w-6 place-items-center rounded-full bg-[#EFFF00] text-[#121212] animate-in zoom-in-50">
                                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                                    </span>
                                )}
                            </span>
                            <span className="relative flex flex-col gap-1">
                                {fig.was && <s className={cn("text-xs tabular-nums", on ? "text-white/40" : "text-muted")}>{fig.was}</s>}
                                <span className={cn("text-[26px] font-black leading-none tracking-[-0.03em] tabular-nums", on ? "text-[#EFFF00]" : "text-foreground/75")} data-testid={`ob-fig-${k}`}>
                                    {fig.big}
                                </span>
                            </span>
                            <span className="relative mt-auto flex flex-col gap-0.5">
                                <span className="text-sm font-bold" dir={dir}>
                                    {t(`ob.p.kind.${k}`)}
                                </span>
                                <span className={cn("text-[11px] leading-4", on ? "text-white/60" : "text-muted")} dir={dir}>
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
                    <Link href={settingsHref("delivery-fees")} className="shrink-0 rounded-full bg-[#121212] px-3 py-1.5 text-xs font-bold text-white">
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
function CondCard({ icon, title, on, onToggle, children, testId }: { icon: ReactNode; title: string; on: boolean; onToggle: (on: boolean) => void; children: ReactNode; testId: string }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <div className={cn("flex flex-col gap-3 rounded-2xl border p-4 transition-colors", on ? "border-[var(--ink)] dark:border-[#EFFF00]/60" : "border-[var(--card-border)]")} data-testid={testId}>
            <div className="flex items-center gap-3">
                <span className="grid h-8 w-8 place-items-center rounded-lg bg-[var(--card-border)]/60 [&_svg]:h-4 [&_svg]:w-4">{icon}</span>
                <span className="flex-1 text-left text-sm font-bold" dir={dir}>
                    {title}
                </span>
                {!on && <span className="text-xs text-muted">{t("ob.cond.off")}</span>}
                <Switch checked={on} onCheckedChange={onToggle} aria-label={title} />
            </div>
            {on && children}
        </div>
    );
}

function CondStep({ draft, set, typical }: { draft: OfferDraft; set: (p: Partial<OfferDraft>) => void; typical: number | null }) {
    const { t, language } = useLanguage();
    const [govsOn, setGovsOn] = useState(draft.governorates.length > 0);
    const toggleGov = (code: GovernorateCode) =>
        set({
            governorates: draft.governorates.includes(code) ? draft.governorates.filter((c) => c !== code) : [...draft.governorates, code],
        });
    return (
        <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,2fr)] items-start gap-3">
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
