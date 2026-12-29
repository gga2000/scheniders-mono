"use client";

import { useMemo, useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@scheniders/ui/dialog";
import { useLanguage } from "@/hooks/use-language";
import { useSaveLadder } from "@/hooks/use-offers";
import { toast } from "@/hooks/use-toast";
import { lossPerUnit, offerSaveRefusal, parseAmount, storePrice, type OfferProduct } from "@/lib/offers/offers-view";
import { MAX_LADDER_PIECES, ladderBase, ladderProblem, ladderTop, rungsOf, starterRungs, unitOf, type LadderProblem, type Rung, type TierRow } from "@/lib/offers/quantity-ladder";
import { cn, formatIQD } from "@/lib/utils";
import { LossDialog } from "./offer-dialogs";
import { DANGER_BTN, FIELD, ICON_BTN, PRIMARY_BTN, ProductThumb, QUIET_BTN } from "./offers-ui";
import { ProductSearch } from "./product-search";

interface Props {
    /** The product whose ladder is edited, or null to pick one. */
    productId: string | null;
    products: readonly OfferProduct[];
    tiers: readonly TierRow[];
    canSeeCost: boolean;
    onClose: () => void;
}

interface DraftRung {
    pieces: string;
    total: string;
}

const draftOf = (rungs: readonly Rung[]): DraftRung[] => rungs.map((r) => ({ pieces: String(r.pieces), total: String(r.total) }));

/** The price a product's ladder steps down from (0 when it cannot have one). */
const baseOf = (p: OfferProduct, tiers: readonly TierRow[]): number => {
    const base = ladderBase(
        p,
        tiers.filter((r) => r.product_id === p.id),
    );
    return "price" in base ? base.price : 0;
};

/** The highest cost among the product and its options on sale: a ladder must
 *  not lose on any of them. */
const costOf = (p: OfferProduct | undefined): number | null => {
    if (!p) return null;
    const costs = [p.cost, ...(p.variants ?? []).filter((v) => v.is_enabled !== false).map((v) => v.cost)].filter((c): c is number => c != null && c > 0);
    return costs.length > 0 ? Math.max(...costs) : null;
};

/** A typed total («45000» or «45,000») as a whole number, or 0 when empty. */
const amountOf = (text: string): number => parseAmount(text) ?? 0;

/**
 * «قطعتين بأقل»: one product's price ladder. The merchant writes what the
 * shopper pays for all the pieces; the store charges the whole-dinar price
 * per piece (product_tiered_pricing) and shows each step as an offer card
 * on the product page.
 */
export function QuantityEditor({ productId, products, tiers, canSeeCost, onClose }: Props) {
    const { t } = useLanguage();
    const saveLadder = useSaveLadder();
    const byId = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
    const withLadder = useMemo(() => new Set(tiers.filter((r) => r.min_quantity >= 2).map((r) => r.product_id)), [tiers]);

    const [chosenId, setChosenId] = useState<string | null>(productId);
    const product = chosenId ? byId.get(chosenId) : undefined;
    const saved = useMemo(() => (chosenId ? rungsOf(tiers.filter((r) => r.product_id === chosenId)) : []), [chosenId, tiers]);
    const [rows, setRows] = useState<DraftRung[]>(() => {
        if (saved.length > 0) return draftOf(saved);
        return product && baseOf(product, tiers) > 0 ? draftOf(starterRungs(baseOf(product, tiers))) : [];
    });
    const [showProblem, setShowProblem] = useState(false);
    const [failed, setFailed] = useState(false);
    const [costMissing, setCostMissing] = useState(false);
    /** Open when the server says a piece sells below cost: what it loses per
     *  order when this member may see cost, else null. */
    const [lossAsk, setLossAsk] = useState<{ amount: number | null } | null>(null);

    const base = product ? ladderBase(product, tiers.filter((r) => r.product_id === product.id)) : null;
    const blocked = base !== null && "block" in base;
    const store = product ? baseOf(product, tiers) : 0;
    /** A top the product editor gave the ladder; saving keeps it. */
    const top = chosenId ? ladderTop(tiers.filter((r) => r.product_id === chosenId)) : null;
    const rungs: Rung[] = rows.map((r) => ({
        pieces: Number(r.pieces),
        total: amountOf(r.total),
    }));
    const problem = product && !blocked ? ladderProblem(rungs, store) : null;
    const cost = costOf(product);
    // The most a piece loses on any step: per order it grows with the pieces.
    const loss = cost === null ? 0 : Math.max(0, ...rungs.map((r) => (r.total > 0 && r.pieces > 0 ? (lossPerUnit(unitOf(r), cost) ?? 0) : 0)));

    const pick = (id: string) => {
        setChosenId(id);
        setShowProblem(false);
        setFailed(false);
        setCostMissing(false);
        const p = byId.get(id);
        const existing = rungsOf(tiers.filter((r) => r.product_id === id));
        setRows(existing.length > 0 ? draftOf(existing) : p && baseOf(p, tiers) > 0 ? draftOf(starterRungs(baseOf(p, tiers))) : []);
    };

    const setRow = (i: number, patch: Partial<DraftRung>) => setRows((rs) => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
    const addRow = () =>
        setRows((rs) => {
            const last = rs.length > 0 ? Number(rs[rs.length - 1].pieces) || 1 : 1;
            const pieces = Math.min(MAX_LADDER_PIECES, last + 1);
            const lastUnit = rs.length > 0 ? Math.floor(amountOf(rs[rs.length - 1].total) / (Number(rs[rs.length - 1].pieces) || 1)) : store;
            return [
                ...rs,
                {
                    pieces: String(pieces),
                    total: String(Math.round((lastUnit * pieces) / 500) * 500),
                },
            ];
        });

    const write = async (next: readonly Rung[], done: string, confirmLoss = false) => {
        if (!chosenId) return;
        setFailed(false);
        setCostMissing(false);
        setLossAsk(null);
        try {
            await saveLadder.mutateAsync({ productId: chosenId, rungs: next, confirmLoss });
            toast({ title: t(done), variant: "success" });
            onClose();
        } catch (error) {
            // The server checks cost like every offer, so members who may not
            // see it are stopped too.
            const refusal = offerSaveRefusal(error);
            if (refusal === "below_cost") setLossAsk({ amount: loss > 0 ? loss : null });
            else if (refusal === "cost_missing") setCostMissing(true);
            else setFailed(true);
        }
    };

    const save = async (confirmLoss = false) => {
        if (!product || blocked || rungs.length === 0 || problem) {
            setShowProblem(true);
            return;
        }
        // Asks first when this member can see the loss; the server asks for
        // everyone else.
        if (!confirmLoss && loss > 0) {
            setLossAsk({ amount: loss });
            return;
        }
        await write(rungs, "offers.qty.saved", confirmLoss);
    };

    const problemText = (p: LadderProblem) => t(`offers.qty.err.${p}`, { price: formatIQD(store) });
    const hasVariants = (product?.variants ?? []).some((v) => v.is_enabled !== false);

    return (
        <>
            <Dialog open onOpenChange={(open) => !open && !saveLadder.isPending && onClose()}>
                <DialogContent className="md:max-w-xl" data-testid="offers-qty-editor">
                    <div className="flex flex-col gap-5">
                        <DialogHeader>
                            <DialogTitle>{t("offers.qty.ed.title")}</DialogTitle>
                            <DialogDescription className="text-left" dir="auto">
                                {t("offers.qty.ed.subtitle")}
                            </DialogDescription>
                        </DialogHeader>

                        <div className="flex flex-col gap-2">
                            <p className="text-left text-sm font-semibold text-foreground" dir="auto">
                                {t("offers.qty.ed.product")}
                            </p>
                            {product && productId !== null ? (
                                <ProductRow product={product} price={store > 0 ? store : storePrice(product)} />
                            ) : product ? (
                                <div className="flex items-center gap-2">
                                    <div className="min-w-0 flex-1">
                                        <ProductRow product={product} price={store > 0 ? store : storePrice(product)} />
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setChosenId(null);
                                            setShowProblem(false);
                                            setFailed(false);
                                            setCostMissing(false);
                                        }}
                                        className="px-2 text-sm font-semibold text-foreground underline underline-offset-4"
                                    >
                                        {t("offers.ed.change")}
                                    </button>
                                </div>
                            ) : (
                                <ProductSearch products={products} excludeIds={withLadder} onPickProduct={pick} onClose={onClose} />
                            )}
                            {blocked ? (
                                <p role="alert" className="rounded-2xl bg-[#E5243B]/10 px-4 py-3 text-left text-sm font-semibold text-[#E5243B] dark:text-red-400" dir="auto" data-testid="offers-qty-blocked">
                                    {t("offers.qty.ed.optionPrices")}
                                </p>
                            ) : (
                                hasVariants && (
                                    <p className="text-left text-xs text-muted" dir="auto">
                                        {t("offers.qty.ed.variants")}
                                    </p>
                                )
                            )}
                        </div>

                        {product && !blocked && (
                            <div className="flex flex-col gap-2" data-testid="offers-qty-rungs">
                                <div className="grid grid-cols-[88px_minmax(0,1fr)_40px] gap-2 px-1 text-left text-xs font-semibold text-muted">
                                    <span>{t("offers.qty.ed.pieces")}</span>
                                    <span>{t("offers.qty.ed.total")}</span>
                                    <span />
                                </div>
                                <p className="px-1 text-left text-xs text-muted" dir="auto">
                                    {t("offers.qty.ed.single", { price: formatIQD(store) })}
                                </p>
                                {top !== null && (
                                    <p className="px-1 text-left text-xs text-muted" dir="auto" data-testid="offers-qty-top">
                                        {t("offers.qty.ed.top", { count: top })}
                                    </p>
                                )}
                                {rows.map((row, i) => {
                                    const r = rungs[i];
                                    const unit = r.pieces > 0 && r.total > 0 ? unitOf(r) : null;
                                    const bad = showProblem && problem?.index === i;
                                    const lose = unit !== null && cost !== null ? (lossPerUnit(unit, cost) ?? 0) : 0;
                                    return (
                                        <div key={i} className="flex flex-col gap-1">
                                            <div className="grid grid-cols-[88px_minmax(0,1fr)_40px] items-center gap-2">
                                                <input
                                                    type="number"
                                                    min={2}
                                                    max={MAX_LADDER_PIECES}
                                                    value={row.pieces}
                                                    onChange={(e) => setRow(i, { pieces: e.target.value })}
                                                    aria-label={t("offers.qty.ed.pieces")}
                                                    className={cn(FIELD, bad && "border-[#E5243B]")}
                                                    data-testid={`offers-qty-pieces-${i}`}
                                                />
                                                <input
                                                    inputMode="numeric"
                                                    value={row.total}
                                                    onChange={(e) => setRow(i, { total: e.target.value })}
                                                    aria-label={t("offers.qty.ed.total")}
                                                    className={cn(FIELD, bad && "border-[#E5243B]")}
                                                    data-testid={`offers-qty-total-${i}`}
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() => setRows((rs) => rs.filter((_, j) => j !== i))}
                                                    className={ICON_BTN}
                                                    aria-label={t("offers.qty.ed.removeRung")}
                                                    title={t("offers.qty.ed.removeRung")}
                                                >
                                                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                                                </button>
                                            </div>
                                            {unit !== null && (
                                                <p className="px-1 text-left text-xs text-muted" dir="auto" data-testid={`offers-qty-line-${i}`}>
                                                    {unit * r.pieces !== r.total && `${t("offers.qty.ed.pays", { amount: formatIQD(unit * r.pieces) })} · `}
                                                    {t("offers.qty.perPiece", { price: formatIQD(unit) })}
                                                    {unit < store &&
                                                        ` · ${t("offers.qty.ed.saves", { amount: formatIQD(store * r.pieces - unit * r.pieces) })}`}
                                                    {canSeeCost && cost !== null && (
                                                        <span className={cn("font-semibold", lose > 0 ? "text-[#E5243B] dark:text-red-400" : "text-[#0E9F6E] dark:text-emerald-400")}>
                                                            {" · "}
                                                            {lose > 0
                                                                ? t("offers.ed.loses", {
                                                                      amount: formatIQD(lose * r.pieces),
                                                                  })
                                                                : t("offers.ed.earns", {
                                                                      amount: formatIQD((unit - Math.round(cost)) * r.pieces),
                                                                  })}
                                                        </span>
                                                    )}
                                                </p>
                                            )}
                                        </div>
                                    );
                                })}
                                {rows.length < MAX_LADDER_PIECES - 1 && (
                                    <button
                                        type="button"
                                        onClick={addRow}
                                        className="inline-flex min-h-9 items-center gap-1.5 self-start rounded-full border border-dashed border-[var(--card-border)] px-3 text-sm font-semibold text-foreground"
                                        data-testid="offers-qty-add-rung"
                                    >
                                        <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                                        {t("offers.qty.ed.addRung")}
                                    </button>
                                )}
                            </div>
                        )}

                        {(showProblem && problem) || failed || costMissing ? (
                            <p role="alert" className="rounded-2xl bg-[#E5243B]/10 px-4 py-3 text-left text-sm font-semibold text-[#E5243B] dark:text-red-400" dir="auto" data-testid="offers-qty-problem">
                                {failed ? t("offers.saveFailed") : costMissing ? t("offers.qty.err.cost_missing") : problem ? problemText(problem.problem) : null}
                            </p>
                        ) : null}

                        <DialogFooter className="gap-2">
                            {saved.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => write([], "offers.qty.removed")}
                                    disabled={saveLadder.isPending}
                                    className={cn(DANGER_BTN, "sm:mr-auto")}
                                    data-testid="offers-qty-remove"
                                >
                                    {t("offers.qty.ed.removeAll")}
                                </button>
                            )}
                            <button type="button" onClick={onClose} disabled={saveLadder.isPending} className={QUIET_BTN}>
                                {t("offers.ed.close")}
                            </button>
                            <button
                                type="button"
                                onClick={() => save()}
                                disabled={saveLadder.isPending || !product}
                                className={PRIMARY_BTN}
                                data-testid="offers-qty-save"
                            >
                                {saveLadder.isPending ? t("offers.ed.saving") : t("offers.ed.save")}
                            </button>
                        </DialogFooter>
                    </div>
                </DialogContent>
            </Dialog>
            {lossAsk !== null && (
                <LossDialog kind="ladder" lossPerUnit={lossAsk.amount} busy={saveLadder.isPending} onCancel={() => setLossAsk(null)} onConfirm={() => save(true)} />
            )}
        </>
    );
}

function ProductRow({ product, price }: { product: OfferProduct; price: number }) {
    const { t } = useLanguage();
    return (
        <div className="flex items-center gap-3 rounded-2xl border border-[var(--card-border)] p-2" data-testid="offers-qty-product">
            <ProductThumb src={product.image_url} size={44} />
            <div className="min-w-0 flex-1">
                <p className="truncate text-left text-sm font-semibold text-foreground" dir="auto">
                    {product.name}
                </p>
                <p className="text-left text-xs text-muted" dir="auto">
                    {t("offers.ed.usualPrice", { price: formatIQD(price) })}
                </p>
            </div>
        </div>
    );
}
