"use client";

import { useId, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { ArrowUpRight, Layers, Plus, ShoppingBag, Sparkles, Timer, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@scheniders/ui/dialog";
import { OFFER_WINDOW_CHOICES } from "@scheniders/shared";
import type { Json } from "@scheniders/supabase";
import { useLanguage } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import { useSaveBumpGroup, useSaveDeal } from "@/hooks/use-offers";
import {
    addOnPrice,
    hiddenReason,
    lossPerUnit,
    offerDraftProblem,
    offerSaveRefusal,
    parseAmount,
    storePrice,
    type BumpGroup,
    type BumpRow,
    type DealRow,
    type OfferDraftProblem,
    type OfferProduct,
} from "@/lib/offers/offers-view";
import { datesDraftOf, datesToSave, type DatesDraft, type DatesProblem, type EndChoice, type StartChoice } from "@/lib/offers/offer-dates";
import { cn, formatIQD } from "@/lib/utils";
import { LossDialog } from "./offer-dialogs";
import { OfferPreview } from "./offer-preview";
import { FIELD, PRIMARY_BTN, ProductThumb, QUIET_BTN } from "./offers-ui";
import { ProductSearch } from "./product-search";

export type OfferType = "form" | "after";

/** A new offer filled in from a «فيرمي لاحظ» idea. */
export interface OfferPrefill {
    type: OfferType;
    triggerProductIds: string[];
    offerId: string;
    price: number;
}

export type EditorTarget =
    | { kind: "new"; type: OfferType | null; prefill?: OfferPrefill }
    | { kind: "deal"; row: DealRow }
    | { kind: "bump"; group: BumpGroup };

interface Props {
    target: EditorTarget;
    products: readonly OfferProduct[];
    categories: ReadonlyArray<{ id: string; name: string }>;
    allBumps: readonly BumpRow[];
    /** This member may see product cost (the earn / lose line). */
    canSeeCost: boolean;
    onClose: () => void;
    /** The «قطعتين بأقل» recipe: the quantity offer has its own editor. */
    onQuantity?: () => void;
}

type Recipe = "after_other" | "after_last" | "qty" | "form";
const RECIPES: ReadonlyArray<{ key: Recipe; icon: typeof Sparkles }> = [
    { key: "after_other", icon: Sparkles },
    { key: "after_last", icon: Timer },
    { key: "qty", icon: Layers },
    { key: "form", icon: ShoppingBag },
];

const DATES_PROBLEM_KEY: Record<DatesProblem, string> = {
    start_day: "offers.ed.dates.start_day",
    end_day: "offers.ed.dates.end_day",
    end_before_start: "offers.ed.dates.end_before_start",
    ended: "offers.ed.dates.ended",
};

const PROBLEM_KEY: Record<OfferDraftProblem, string> = {
    offer: "offers.ed.need.offer",
    trigger: "offers.ed.need.trigger",
    price: "offers.ed.need.price",
    price_high: "offers.ed.notBelow",
    percent: "offers.ed.need.percent",
    last_price: "offers.ed.need.lastPrice",
    last_high: "offers.ed.notBelow",
};

function isRecord(v: unknown): v is Record<string, unknown> {
    return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** The offer row's words with this language's headline set (or cleared);
 *  every other word, and the headline in other languages, stays. */
function copyWithHeadline(copy: unknown, language: string, headline: string): Json | null {
    const next: Record<string, Json> = isRecord(copy) ? { ...(copy as Record<string, Json>) } : {};
    const current = isRecord(next.headline_i18n) ? { ...(next.headline_i18n as Record<string, Json>) } : {};
    if (headline) current[language] = headline;
    else delete current[language];
    if (Object.keys(current).length > 0) next.headline_i18n = current;
    else delete next.headline_i18n;
    return Object.keys(next).length > 0 ? next : null;
}

function headlineOf(copy: unknown, language: string): string {
    if (!isRecord(copy) || !isRecord(copy.headline_i18n)) return "";
    const v = copy.headline_i18n[language];
    return typeof v === "string" ? v : "";
}

/**
 * Make or change one offer: its kind (the add-on box in the order form, or
 * the offer after the order), what triggers it and its price, then the
 * shopper's view. A price below cost asks first; a product with no cost on
 * file can be saved only as a draft (the database refuses to switch it on).
 */
export function OfferEditor({ target, products, categories, allBumps, canSeeCost, onClose, onQuantity }: Props) {
    const { t, language } = useLanguage();
    const saveDeal = useSaveDeal();
    const saveBumps = useSaveBumpGroup();

    const deal = target.kind === "deal" ? target.row : null;
    const group = target.kind === "bump" ? target.group : null;
    const editing = deal !== null || group !== null;
    const prefill = target.kind === "new" ? (target.prefill ?? null) : null;
    const saved = deal ?? group;

    const [recipes, setRecipes] = useState(target.kind === "new" && target.type === null && prefill === null);
    const [type, setType] = useState<OfferType | null>(deal ? "after" : group ? "form" : target.kind === "new" ? (prefill?.type ?? target.type) : null);
    const [triggerProducts, setTriggerProducts] = useState<string[]>(deal?.trigger_product_ids ?? group?.trigger_product_ids ?? prefill?.triggerProductIds ?? []);
    const [triggerCategories, setTriggerCategories] = useState<string[]>(deal?.trigger_category_ids ?? []);
    const [offerId, setOfferId] = useState<string | null>(deal?.offer_product_id ?? group?.bump_product_id ?? prefill?.offerId ?? null);
    const [priceMode, setPriceMode] = useState<"fixed" | "percent">(group && group.fixed_price === null ? "percent" : "fixed");
    const [price, setPrice] = useState(String(deal?.offer_price ?? group?.fixed_price ?? prefill?.price ?? ""));
    const [percent, setPercent] = useState(group && group.fixed_price === null ? String(group.discount_percentage) : "");
    const [windowMinutes, setWindowMinutes] = useState<number>(deal?.window_minutes ?? 10);
    const [lastOn, setLastOn] = useState(deal?.last_chance_product_id != null);
    const [lastId, setLastId] = useState<string | null>(deal?.last_chance_product_id ?? null);
    const [lastPrice, setLastPrice] = useState(deal?.last_chance_price != null ? String(deal.last_chance_price) : "");
    const [look, setLook] = useState<"card" | "story">(deal?.look ?? "card");
    const [headline, setHeadline] = useState(deal ? headlineOf(deal.copy, language) : (group?.headline ?? ""));
    const [name, setName] = useState(deal?.name ?? "");
    const [picking, setPicking] = useState<"trigger" | "offer" | "last" | null>(null);
    const [showProblem, setShowProblem] = useState(false);
    const [refusal, setRefusal] = useState<string | null>(null);
    const [lossAsk, setLossAsk] = useState<{ active: boolean; amount: number | null } | null>(null);
    const [openedAt] = useState(() => Date.now());
    const [dates, setDates] = useState<DatesDraft>(() => datesDraftOf(saved, openedAt));
    const keepStart = saved?.starts_at ?? null;
    const keepEnd = saved?.ends_at ?? null;

    const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
    const catName = useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories]);
    const offered = offerId ? byId.get(offerId) : undefined;
    const lastProduct = lastId ? byId.get(lastId) : undefined;

    const fixed = parseAmount(price);
    const pct = parseAmount(percent);
    const unitPrice = offered
        ? type === "form" && priceMode === "percent"
            ? pct !== null && pct < 100
                ? addOnPrice({ discount_percentage: pct, fixed_price: null }, storePrice(offered))
                : null
            : fixed
        : null;
    const lastUnit = parseAmount(lastPrice);

    const problem = type
        ? offerDraftProblem({
              type,
              offerProduct: offered,
              triggerCount: triggerProducts.length,
              priceMode,
              price: fixed,
              percent: pct,
              lastChance: type === "after" && lastOn ? { product: lastProduct, price: lastUnit } : null,
          })
        : "offer";
    const datesResult = datesToSave(dates, openedAt, keepStart, keepEnd);
    const datesProblem = "problem" in datesResult ? datesResult.problem : null;
    const problemText = problem
        ? t(PROBLEM_KEY[problem], {
              price: formatIQD(storePrice((problem === "last_high" ? lastProduct : offered) ?? { price: 0 })),
          })
        : datesProblem
          ? t(DATES_PROBLEM_KEY[datesProblem])
          : null;

    const loss = Math.max(
        unitPrice !== null && offered ? (lossPerUnit(unitPrice, offered.cost) ?? 0) : 0,
        type === "after" && lastOn && lastUnit !== null && lastProduct ? (lossPerUnit(lastUnit, lastProduct.cost) ?? 0) : 0,
    );
    const busy = saveDeal.isPending || saveBumps.isPending;
    const wasActive = deal?.is_active ?? group?.is_active ?? false;

    const write = async (active: boolean, confirmLoss: boolean) => {
        if (!type || !offerId) return;
        const when = datesToSave(dates, Date.now(), keepStart, keepEnd, !active);
        if ("problem" in when) return;
        if (type === "after") {
            await saveDeal.mutateAsync({
                id: deal?.id ?? null,
                input: {
                    name: name.trim() || null,
                    offer_product_id: offerId,
                    trigger_product_ids: triggerProducts,
                    trigger_category_ids: triggerCategories,
                    offer_price: fixed ?? 0,
                    window_minutes: windowMinutes,
                    look,
                    copy: copyWithHeadline(deal?.copy, language, headline.trim()),
                    last_chance_product_id: lastOn ? lastId : null,
                    last_chance_price: lastOn ? lastUnit : null,
                    starts_at: when.starts_at,
                    ends_at: when.ends_at,
                    is_active: active,
                    confirmLoss,
                },
            });
        } else {
            await saveBumps.mutateAsync({
                previous: group?.rows ?? [],
                allRows: allBumps,
                input: {
                    trigger_product_ids: triggerProducts,
                    bump_product_id: offerId,
                    discount_percentage: priceMode === "percent" ? (pct ?? 0) : 0,
                    fixed_price: priceMode === "fixed" ? fixed : null,
                    headline: headline.trim() || null,
                    starts_at: when.starts_at,
                    ends_at: when.ends_at,
                    is_active: active,
                    confirmLoss,
                },
            });
        }
    };

    const save = async (active: boolean, confirmLoss = false) => {
        setRefusal(null);
        // An ended offer can still be saved off (renamed, switched off).
        if (problem || (datesProblem && !(datesProblem === "ended" && !active))) {
            setShowProblem(true);
            return;
        }
        // Switching on below cost asks first, when this member can see the loss.
        if (active && !confirmLoss && loss > 0) {
            setLossAsk({ active, amount: loss });
            return;
        }
        try {
            await write(active, confirmLoss);
            setLossAsk(null);
            toast({ title: t("offers.saved"), variant: "success" });
            onClose();
        } catch (err) {
            const why = offerSaveRefusal(err);
            if (why === "below_cost" && !confirmLoss) {
                // The database knows a cost this member cannot see.
                setLossAsk({ active, amount: null });
                return;
            }
            setLossAsk(null);
            if (why === "cost_missing") setRefusal(t("offers.err.cost_missing"));
            else if (why === "duplicate") setRefusal(t("offers.err.duplicate"));
            else setRefusal(t("offers.saveFailed"));
        }
    };

    const triggerExclude = useMemo(() => new Set([...triggerProducts, ...triggerCategories, ...(offerId ? [offerId] : [])]), [triggerProducts, triggerCategories, offerId]);
    const windowChoices = OFFER_WINDOW_CHOICES.includes(windowMinutes as (typeof OFFER_WINDOW_CHOICES)[number])
        ? [...OFFER_WINDOW_CHOICES]
        : [...OFFER_WINDOW_CHOICES, windowMinutes].sort((a, b) => a - b);
    const minutes = (n: number) => t(n <= 10 ? "offers.ed.minutesFew" : "offers.ed.minutesMany", { n });

    return (
        <>
            <Dialog open onOpenChange={(open) => !open && !busy && onClose()}>
                <DialogContent className="md:max-w-5xl" data-testid="offers-editor">
                    <div className="flex flex-col gap-5">
                        <DialogHeader>
                            <DialogTitle>{editing ? t("offers.ed.editTitle") : t("offers.ed.newTitle")}</DialogTitle>
                            <DialogDescription className="text-left" dir="auto">
                                {t("offers.ed.subtitle")}
                            </DialogDescription>
                        </DialogHeader>

                        {recipes ? (
                            <Recipes
                                onPick={(recipe) => {
                                    if (recipe === "qty") {
                                        onQuantity?.();
                                        return;
                                    }
                                    if (recipe === "form") {
                                        setType("form");
                                        setPriceMode("percent");
                                        setPercent("10");
                                    } else {
                                        setType("after");
                                        if (recipe === "after_last") setLastOn(true);
                                    }
                                    setRecipes(false);
                                }}
                                onScratch={() => setRecipes(false)}
                                showQuantity={onQuantity !== undefined}
                            />
                        ) : (
                        <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_252px]">
                            <div className="flex min-w-0 flex-col gap-6">
                                <Step n={1} title={t("offers.ed.step1")}>
                                    <div className="grid grid-cols-2 gap-2" role="radiogroup">
                                        {(["form", "after"] as const).map((kind) => (
                                            <button
                                                key={kind}
                                                type="button"
                                                role="radio"
                                                aria-checked={type === kind}
                                                disabled={editing}
                                                onClick={() => setType(kind)}
                                                data-testid={`offers-type-${kind}`}
                                                className={cn(
                                                    "flex min-h-16 items-start gap-3 rounded-2xl border p-3 text-left disabled:cursor-default",
                                                    type === kind
                                                        ? "border-[var(--ink)] bg-[var(--ink)] text-white dark:border-[#EFFF00] dark:bg-[#EFFF00] dark:text-[#121212]"
                                                        : "border-[var(--card-border)] text-foreground disabled:opacity-50",
                                                )}
                                            >
                                                {kind === "form" ? (
                                                    <ShoppingBag className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                                                ) : (
                                                    <Sparkles className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                                                )}
                                                <span className="flex flex-col" dir="auto">
                                                    <span className="text-sm font-semibold">{t(`offers.ed.type.${kind}`)}</span>
                                                    <span className="text-xs opacity-70">{t(`offers.ed.type.${kind}Where`)}</span>
                                                </span>
                                            </button>
                                        ))}
                                    </div>
                                </Step>

                                {type && (
                                    <Step n={2} title={t("offers.ed.step2")}>
                                        <Field label={t("offers.ed.when")} hint={t(type === "after" ? "offers.ed.whenHintAfter" : "offers.ed.whenHintForm")}>
                                            <div className="flex flex-wrap gap-2">
                                                {triggerCategories.map((id) => (
                                                    <Tag
                                                        key={id}
                                                        label={t("offers.card.category", { name: catName.get(id) ?? "…" })}
                                                        removeLabel={t("offers.ed.remove", { name: catName.get(id) ?? "" })}
                                                        onRemove={() => setTriggerCategories((ids) => ids.filter((x) => x !== id))}
                                                    />
                                                ))}
                                                {triggerProducts.map((id) => (
                                                    <Tag
                                                        key={id}
                                                        label={byId.get(id)?.name ?? "…"}
                                                        removeLabel={t("offers.ed.remove", { name: byId.get(id)?.name ?? "" })}
                                                        onRemove={() => setTriggerProducts((ids) => ids.filter((x) => x !== id))}
                                                    />
                                                ))}
                                                {picking !== "trigger" && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setPicking("trigger")}
                                                        className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-dashed border-[var(--card-border)] px-3 text-sm font-semibold text-foreground"
                                                        data-testid="offers-add-trigger"
                                                    >
                                                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                                        {t(type === "after" ? "offers.ed.addTrigger" : "offers.ed.addTriggerProduct")}
                                                    </button>
                                                )}
                                            </div>
                                            {picking === "trigger" && (
                                                <ProductSearch
                                                    products={products}
                                                    categories={type === "after" ? categories : undefined}
                                                    excludeIds={triggerExclude}
                                                    onPickProduct={(id) => {
                                                        setTriggerProducts((ids) => [...ids, id]);
                                                        setPicking(null);
                                                    }}
                                                    onPickCategory={
                                                        type === "after"
                                                            ? (id) => {
                                                                  setTriggerCategories((ids) => [...ids, id]);
                                                                  setPicking(null);
                                                              }
                                                            : undefined
                                                    }
                                                    onClose={() => setPicking(null)}
                                                />
                                            )}
                                        </Field>

                                        <Field label={t("offers.ed.offer")}>
                                            {picking === "offer" ? (
                                                <ProductSearch
                                                    products={products}
                                                    excludeIds={new Set(triggerProducts)}
                                                    onPickProduct={(id) => {
                                                        setOfferId(id);
                                                        setLastId((last) => last ?? (lastOn ? id : null));
                                                        setPicking(null);
                                                    }}
                                                    onClose={() => setPicking(null)}
                                                />
                                            ) : (
                                                <ChosenProduct
                                                    product={offered}
                                                    canSeeCost={canSeeCost}
                                                    onChange={() => setPicking("offer")}
                                                    testId="offers-offered"
                                                />
                                            )}
                                        </Field>

                                        {type === "form" && (
                                            <div className="flex gap-2" role="radiogroup">
                                                {(["fixed", "percent"] as const).map((mode) => (
                                                    <button
                                                        key={mode}
                                                        type="button"
                                                        role="radio"
                                                        aria-checked={priceMode === mode}
                                                        onClick={() => setPriceMode(mode)}
                                                        data-testid={`offers-price-mode-${mode}`}
                                                        className={cn(
                                                            "min-h-9 rounded-full border px-3 text-sm font-semibold",
                                                            priceMode === mode
                                                                ? "border-[var(--ink)] bg-[var(--ink)] text-white dark:border-[#EFFF00] dark:bg-[#EFFF00] dark:text-[#121212]"
                                                                : "border-[var(--card-border)] text-foreground",
                                                        )}
                                                    >
                                                        {t(mode === "fixed" ? "offers.ed.priceFixed" : "offers.ed.pricePercent")}
                                                    </button>
                                                ))}
                                            </div>
                                        )}

                                        {type === "form" && priceMode === "percent" ? (
                                            <Field label={t("offers.ed.percent")}>
                                                <input
                                                    inputMode="numeric"
                                                    value={percent}
                                                    onChange={(e) => setPercent(e.target.value)}
                                                    className={FIELD}
                                                    placeholder="20"
                                                    data-testid="offers-percent"
                                                />
                                            </Field>
                                        ) : (
                                            <Field label={t("offers.ed.price")}>
                                                <input
                                                    inputMode="numeric"
                                                    value={price}
                                                    onChange={(e) => setPrice(e.target.value)}
                                                    className={FIELD}
                                                    placeholder={offered ? String(Math.round(storePrice(offered) * 0.8)) : ""}
                                                    data-testid="offers-price"
                                                />
                                            </Field>
                                        )}
                                        <MoneyLine product={offered} unitPrice={unitPrice} canSeeCost={canSeeCost} />

                                        {type === "after" && (
                                            <>
                                                <Field label={t("offers.ed.clock")}>
                                                    <div className="flex flex-wrap gap-2" role="radiogroup">
                                                        {windowChoices.map((n) => (
                                                            <button
                                                                key={n}
                                                                type="button"
                                                                role="radio"
                                                                aria-checked={windowMinutes === n}
                                                                onClick={() => setWindowMinutes(n)}
                                                                className={cn(
                                                                    "min-h-10 rounded-full border px-4 text-sm font-semibold",
                                                                    windowMinutes === n
                                                                        ? "border-[var(--ink)] bg-[var(--ink)] text-white dark:border-[#EFFF00] dark:bg-[#EFFF00] dark:text-[#121212]"
                                                                        : "border-[var(--card-border)] text-foreground",
                                                                )}
                                                            >
                                                                {minutes(n)}
                                                            </button>
                                                        ))}
                                                    </div>
                                                </Field>

                                                <Field label={t("offers.ed.lastChance")} hint={t("offers.ed.lastChanceHint")}>
                                                    {!lastOn ? (
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setLastOn(true);
                                                                setLastId((id) => id ?? offerId);
                                                            }}
                                                            className="inline-flex min-h-9 items-center gap-1.5 self-start rounded-full border border-dashed border-[var(--card-border)] px-3 text-sm font-semibold text-foreground"
                                                            data-testid="offers-last-on"
                                                        >
                                                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                                            {t("offers.ed.lastChanceOn")}
                                                        </button>
                                                    ) : (
                                                        <div className="flex flex-col gap-2">
                                                            {picking === "last" ? (
                                                                <ProductSearch
                                                                    products={products}
                                                                    onPickProduct={(id) => {
                                                                        setLastId(id);
                                                                        setPicking(null);
                                                                    }}
                                                                    onClose={() => setPicking(null)}
                                                                />
                                                            ) : (
                                                                <ChosenProduct
                                                                    product={lastProduct}
                                                                    canSeeCost={canSeeCost}
                                                                    onChange={() => setPicking("last")}
                                                                    testId="offers-last"
                                                                />
                                                            )}
                                                            <input
                                                                inputMode="numeric"
                                                                value={lastPrice}
                                                                onChange={(e) => setLastPrice(e.target.value)}
                                                                className={FIELD}
                                                                placeholder={t("offers.ed.lastPrice")}
                                                                aria-label={t("offers.ed.lastPrice")}
                                                                data-testid="offers-last-price"
                                                            />
                                                            <MoneyLine product={lastProduct} unitPrice={lastUnit} canSeeCost={canSeeCost} />
                                                            <button
                                                                type="button"
                                                                onClick={() => setLastOn(false)}
                                                                className="self-start text-sm font-semibold text-muted underline underline-offset-4"
                                                            >
                                                                {t("offers.ed.lastChanceRemove")}
                                                            </button>
                                                        </div>
                                                    )}
                                                </Field>
                                            </>
                                        )}

                                        <DatesField value={dates} onChange={setDates} />

                                        <Field label={t("offers.ed.headline")}>
                                            <input
                                                value={headline}
                                                onChange={(e) => setHeadline(e.target.value)}
                                                maxLength={120}
                                                className={FIELD}
                                                placeholder={t("offers.ed.headlinePlaceholder")}
                                                dir="auto"
                                            />
                                        </Field>
                                        {type === "after" && (
                                            <Field label={t("offers.ed.name")} hint={t("offers.ed.nameHint")}>
                                                <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} className={FIELD} dir="auto" />
                                            </Field>
                                        )}
                                    </Step>
                                )}
                            </div>

                            <aside className="flex flex-col gap-3">
                                <Step n={3} title={t("offers.ed.step3")}>
                                    {type === "after" && (
                                        <div className="grid grid-cols-2 gap-1 rounded-2xl border border-[var(--card-border)] p-1 [--pick-bg:var(--ink)] dark:[--pick-bg:#EFFF00] [--pick-radius:12px]" role="radiogroup" data-slide-pick="">
                                            {(["card", "story"] as const).map((l) => (
                                                <button
                                                    key={l}
                                                    type="button"
                                                    role="radio"
                                                    aria-checked={look === l}
                                                    onClick={() => setLook(l)}
                                                    data-testid={`offers-look-${l}`}
                                                    className={cn(
                                                        "min-h-9 rounded-xl text-xs font-semibold",
                                                        look === l ? "bg-[var(--ink)] text-white dark:bg-[#EFFF00] dark:text-[#121212]" : "text-foreground",
                                                    )}
                                                >
                                                    {t(`offers.card.look.${l}`)}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                    {type && (
                                        <OfferPreview
                                            type={type}
                                            look={look}
                                            productName={offered?.short_name || offered?.name || null}
                                            image={offered?.image_url ?? null}
                                            price={unitPrice}
                                            storePrice={offered ? storePrice(offered) : null}
                                            windowMinutes={windowMinutes}
                                            headline={headline.trim()}
                                        />
                                    )}
                                </Step>
                            </aside>
                        </div>
                        )}

                        {(showProblem && problemText) || refusal ? (
                            <p role="alert" className="rounded-2xl bg-[#E5243B]/10 px-4 py-3 text-left text-sm font-semibold text-[#E5243B]" dir="auto">
                                {refusal ?? problemText}
                            </p>
                        ) : null}

                        <DialogFooter className="gap-2">
                            <button type="button" onClick={onClose} disabled={busy} className={QUIET_BTN}>
                                {t("offers.ed.close")}
                            </button>
                            <button type="button" onClick={() => save(false)} disabled={busy || !type} className={QUIET_BTN} data-testid="offers-save-draft">
                                {t("offers.ed.draft")}
                            </button>
                            <button type="button" onClick={() => save(true)} disabled={busy || !type} className={PRIMARY_BTN} data-testid="offers-save-on">
                                {busy ? t("offers.ed.saving") : wasActive ? t("offers.ed.save") : t("offers.ed.launch")}
                            </button>
                        </DialogFooter>
                    </div>
                </DialogContent>
            </Dialog>
            {lossAsk && (
                <LossDialog
                    lossPerUnit={lossAsk.amount}
                    busy={busy}
                    onCancel={() => setLossAsk(null)}
                    onConfirm={() => save(lossAsk.active, true)}
                />
            )}
        </>
    );
}

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
    return (
        <section className="flex flex-col gap-3">
            <h3 className="flex items-center gap-2 text-left text-base font-bold text-foreground" dir="auto">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[var(--ink)] text-xs text-white dark:bg-[#EFFF00] dark:text-[#121212]">{n}</span>
                {title}
            </h3>
            {children}
        </section>
    );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
    return (
        <div className="flex flex-col gap-2">
            <div>
                <p className="text-left text-sm font-semibold text-foreground" dir="auto">
                    {label}
                </p>
                {hint && (
                    <p className="text-left text-xs text-muted" dir="auto">
                        {hint}
                    </p>
                )}
            </div>
            {children}
        </div>
    );
}

function Tag({ label, removeLabel, onRemove }: { label: string; removeLabel: string; onRemove: () => void }) {
    return (
        <span className="inline-flex min-h-9 items-center gap-1 rounded-full bg-[var(--card-border)]/60 pl-3 pr-1 text-sm text-foreground" dir="auto">
            {label}
            <button type="button" onClick={onRemove} aria-label={removeLabel} className="grid h-7 w-7 place-items-center rounded-full hover:bg-[var(--card-border)]">
                <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
        </span>
    );
}

/** The product an offer sells, with its stock and usual price, and why the
 *  store would hide it right now. */
function ChosenProduct({ product, canSeeCost, onChange, testId }: { product: OfferProduct | undefined; canSeeCost: boolean; onChange: () => void; testId: string }) {
    const { t } = useLanguage();
    if (!product) {
        return (
            <button type="button" onClick={onChange} className={cn(QUIET_BTN, "self-start")} data-testid={`${testId}-pick`}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                {t("offers.ed.pick")}
            </button>
        );
    }
    const hidden = hiddenReason(product);
    const stock = product.storefront_stock;
    return (
        <div className="flex flex-col gap-2">
            <div className="flex items-center gap-3 rounded-2xl border border-[var(--card-border)] p-2" data-testid={testId}>
                <ProductThumb src={product.image_url} size={44} />
                <div className="min-w-0 flex-1">
                    <p className="truncate text-left text-sm font-semibold text-foreground" dir="auto">
                        {product.name}
                    </p>
                    <p className="text-left text-xs text-muted" dir="auto">
                        {stock != null ? `${t("offers.ed.inStock", { n: stock })} · ` : ""}
                        {t("offers.ed.usualPrice", { price: formatIQD(storePrice(product)) })}
                    </p>
                </div>
                <button type="button" onClick={onChange} className="px-2 text-sm font-semibold text-foreground underline underline-offset-4">
                    {t("offers.ed.change")}
                </button>
            </div>
            {hidden && (
                <p className="text-left text-xs font-semibold text-[#E5243B]" dir="auto">
                    {t(`offers.hidden.${hidden}`)}
                </p>
            )}
            {canSeeCost && !(product.cost != null && product.cost > 0) && (
                <p className="flex flex-wrap items-center gap-2 text-left text-xs text-[#B45309]" dir="auto">
                    {t("offers.ed.noCost")}
                    <Link href={`/products/${product.id}/edit`} className="inline-flex items-center gap-0.5 font-semibold underline underline-offset-4">
                        {t("offers.ed.openProduct")}
                        <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                    </Link>
                </p>
            )}
        </div>
    );
}

/** «كلفته 7,500 · تربح 4,500 بكل طلب يوصل», for members who may see cost. */
function MoneyLine({ product, unitPrice, canSeeCost }: { product: OfferProduct | undefined; unitPrice: number | null; canSeeCost: boolean }) {
    const { t } = useLanguage();
    if (!canSeeCost || !product || unitPrice === null || !(product.cost != null && product.cost > 0)) return null;
    const lose = lossPerUnit(unitPrice, product.cost) ?? 0;
    return (
        <p className={cn("text-left text-xs font-semibold", lose > 0 ? "text-[#E5243B]" : "text-[#0E9F6E]")} dir="auto" data-testid="offers-money-line">
            {t("offers.ed.cost", { cost: formatIQD(product.cost) })}
            {" · "}
            {lose > 0
                ? t("offers.ed.loses", { amount: formatIQD(lose) })
                : t("offers.ed.earns", { amount: formatIQD(unitPrice - Math.round(product.cost)) })}
        </p>
    );
}

/** The recipes a new offer starts from: each fills the editor in. */
function Recipes({ onPick, onScratch, showQuantity }: { onPick: (r: Recipe) => void; onScratch: () => void; showQuantity: boolean }) {
    const { t } = useLanguage();
    return (
        <section className="flex flex-col gap-3" data-testid="offers-recipes">
            <div>
                <h3 className="text-left text-base font-bold text-foreground" dir="auto">
                    {t("offers.recipes")}
                </h3>
                <p className="text-left text-xs text-muted" dir="auto">
                    {t("offers.recipesHint")}
                </p>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
                {RECIPES.filter((r) => showQuantity || r.key !== "qty").map(({ key, icon: Icon }) => (
                    <button
                        key={key}
                        type="button"
                        onClick={() => onPick(key)}
                        data-testid={`offers-recipe-${key}`}
                        className="flex min-h-24 items-start gap-3 rounded-2xl border border-[var(--card-border)] p-4 text-left text-foreground hover:border-[var(--ink)] dark:hover:border-[#EFFF00]"
                    >
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--card-border)]/60">
                            <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <span className="flex flex-col gap-0.5" dir="auto">
                            <span className="text-sm font-semibold">{t(`offers.recipe.${key}.title`)}</span>
                            <span className="text-xs text-muted">{t(`offers.recipe.${key}.body`)}</span>
                        </span>
                    </button>
                ))}
            </div>
            <button type="button" onClick={onScratch} className={cn(QUIET_BTN, "self-start")} data-testid="offers-recipe-scratch">
                {t("offers.recipe.scratch")}
            </button>
        </section>
    );
}

function Chips<T extends string>({
    value,
    options,
    label,
    onChange,
    testId,
    labelledBy,
}: {
    value: T;
    options: readonly T[];
    label: (v: T) => string;
    onChange: (v: T) => void;
    testId: string;
    labelledBy: string;
}) {
    return (
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-labelledby={labelledBy}>
            {options.map((o) => (
                <button
                    key={o}
                    type="button"
                    role="radio"
                    aria-checked={value === o}
                    onClick={() => onChange(o)}
                    data-testid={`${testId}-${o}`}
                    className={cn(
                        "min-h-9 rounded-full border px-3 text-sm font-semibold",
                        value === o
                            ? "border-[var(--ink)] bg-[var(--ink)] text-white dark:border-[#EFFF00] dark:bg-[#EFFF00] dark:text-[#121212]"
                            : "border-[var(--card-border)] text-foreground",
                    )}
                >
                    {label(o)}
                </button>
            ))}
        </div>
    );
}

const START_CHOICES: readonly StartChoice[] = ["now", "day"];
const END_CHOICES: readonly EndChoice[] = ["never", "week", "month_end", "day"];

/** When the offer runs: start and end chips, a day picker for «يوم معيّن». */
function DatesField({ value, onChange }: { value: DatesDraft; onChange: (d: DatesDraft) => void }) {
    const { t } = useLanguage();
    const ids = useId();
    return (
        <Field label={t("offers.ed.dates")} hint={t("offers.ed.datesHint")}>
            <div className="grid gap-3 rounded-2xl border border-[var(--card-border)] p-3" data-testid="offers-dates">
                <div className="flex flex-wrap items-center gap-3">
                    <span id={`${ids}-start`} className="w-12 text-left text-xs font-semibold text-muted" dir="auto">
                        {t("offers.ed.start")}
                    </span>
                    <Chips value={value.start} options={START_CHOICES} label={(o) => t(`offers.ed.start.${o}`)} onChange={(start) => onChange({ ...value, start })} testId="offers-start" labelledBy={`${ids}-start`} />
                    {value.start === "day" && (
                        <input
                            type="date"
                            value={value.startDay}
                            onChange={(e) => onChange({ ...value, startDay: e.target.value })}
                            aria-label={t("offers.ed.startDay")}
                            className={cn(FIELD, "h-9 w-auto")}
                            data-testid="offers-start-input"
                        />
                    )}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                    <span id={`${ids}-end`} className="w-12 text-left text-xs font-semibold text-muted" dir="auto">
                        {t("offers.ed.end")}
                    </span>
                    <Chips value={value.end} options={END_CHOICES} label={(o) => t(`offers.ed.end.${o}`)} onChange={(end) => onChange({ ...value, end })} testId="offers-end" labelledBy={`${ids}-end`} />
                    {value.end === "day" && (
                        <input
                            type="date"
                            value={value.endDay}
                            onChange={(e) => onChange({ ...value, endDay: e.target.value })}
                            aria-label={t("offers.ed.endDay")}
                            title={t("offers.ed.endDayHint")}
                            className={cn(FIELD, "h-9 w-auto")}
                            data-testid="offers-end-input"
                        />
                    )}
                </div>
            </div>
        </Field>
    );
}
