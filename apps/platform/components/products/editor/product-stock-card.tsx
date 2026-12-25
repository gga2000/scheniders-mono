"use client";

import { useRef, useState } from "react";
import { AlertTriangle, Bell, Minus, Plus } from "lucide-react";
import type { ProductEditorFormData } from "@/hooks/use-product-editor";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { parseStorefrontStock } from "@/lib/storefront-stock";
import { cn, typedWhole } from "@/lib/utils";
import { CardTitle, EditCue, editorCard, fieldBox, fieldLabel } from "./editor-card";
import { amountOf, productSoldBy, stepsFor } from "@scheniders/shared";

/**
 * A count typed as an amount (1.5 kg) for a product sold by the kilo: the
 * text stays as typed while the box is in use («1.» must not snap to «1»),
 * and every change stores whole steps.
 */
function AmountInput({ steps, step, onSteps, ...rest }: { steps: number; step: number; onSteps: (steps: number) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type">) {
    const [text, setText] = useState<string | null>(null);
    const shown = steps === 0 ? "" : String(amountOf(steps, step));
    return (
        <input
            {...rest}
            type="text"
            inputMode="decimal"
            value={text ?? shown}
            onFocus={() => setText(shown)}
            onBlur={() => setText(null)}
            onChange={(e) => {
                const raw = e.target.value.replace(",", ".").replace(/[^0-9.]/g, "");
                setText(raw);
                const n = Number(raw);
                if (raw === "" || Number.isFinite(n)) onSteps(raw === "" ? 0 : stepsFor(n, step));
            }}
        />
    );
}

/**
 * Units on the shelf. A product sold in sizes keeps its stock on its sizes
 * (B10), so its shelf count is the total of its enabled sizes.
 */
export function shelfStock(formData: ProductEditorFormData): { stock: number; bySize: boolean } {
    const sizes = formData.variants.filter((v) => v.is_enabled !== false);
    if (sizes.length === 0) return { stock: formData.stock_quantity, bySize: false };
    return { stock: sizes.reduce((sum, v) => sum + (v.stock_quantity || 0), 0), bySize: true };
}

/** What the store shows: the real count (and it keeps selling at 0), the merchant's own number, or sold out. */
export type StoreShows = "shelf" | "own" | "out";

export function storeShows(formData: Pick<ProductEditorFormData, "storefront_sold_out" | "storefront_stock">): StoreShows {
    if (formData.storefront_sold_out) return "out";
    return formData.storefront_stock != null ? "own" : "shelf";
}

interface ProductStockCardProps {
    formData: ProductEditorFormData;
    updateField: <K extends keyof ProductEditorFormData>(field: K, value: ProductEditorFormData[K]) => void;
    reservedQuantity?: number;
    /** A new product: no low-stock line and no red before anything is typed. */
    isNew: boolean;
    /** A value in this card changed and is not saved yet. */
    changed?: boolean;
}

const noSpin = "[appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none";
const step =
    "h-[34px] w-[34px] shrink-0 inline-flex items-center justify-center rounded-lg bg-[var(--background)] text-foreground hover:bg-[var(--card-border)] transition-colors disabled:opacity-40 disabled:cursor-not-allowed";

/**
 * The stock a merchant changes, and what the store shows of it. The alert
 * number keeps its default on 52 of 59 products (8 Dec), so it is one quiet
 * line in the corner; the store choice was hidden in «خيارات أكثر» though
 * 41 of 59 products set their own number, so it sits here (Ali, 7 Dec).
 */
export function ProductStockCard({ formData, updateField, reservedQuantity = 0, isNew, changed }: ProductStockCardProps) {
    const { t } = useLanguage();
    const textDir = useTextDir();
    const [alertOpen, setAlertOpen] = useState(false);
    const { stock, bySize } = shelfStock(formData);
    const available = stock - reservedQuantity;
    const setStock = (n: number) => updateField("stock_quantity", Math.max(0, n));
    // Sold by the kilo (idea 18): counts are whole steps, read and typed as kilos.
    const by = productSoldBy(formData);
    const amt = (steps: number) => (by ? String(amountOf(steps, by.step)) : String(steps));
    const unitWord = by ? t(`sellUnit.${by.unit}`) : t("productEditor.stock.pieces");

    // The store's own number is remembered while another choice is picked, so picking it again brings it back.
    const shows = storeShows(formData);
    const lastOwn = useRef<number | null>(null);
    const choose = (next: StoreShows) => {
        if (formData.storefront_stock != null) lastOwn.current = formData.storefront_stock;
        if (next === "out") {
            updateField("storefront_sold_out", true);
            return;
        }
        updateField("storefront_sold_out", false);
        updateField("storefront_stock", next === "own" ? (lastOwn.current ?? Math.max(0, available)) : null);
    };
    const choices: { id: StoreShows; label: string }[] = [
        { id: "shelf", label: t("productEditor.stock.shelf") },
        { id: "own", label: t("productEditor.stock.own") },
        { id: "out", label: t("productEditor.stock.out") },
    ];
    const hint =
        shows === "out"
            ? t("productEditor.stock.outHint")
            : shows === "own"
              ? t("productEditor.stock.ownHint", { n: amt(formData.storefront_stock ?? 0) })
              : isNew
                ? t("productEditor.stock.shelfHintNew")
                : t("productEditor.stock.shelfHint", { n: amt(Math.max(0, available)) });

    const alert = isNew ? null : alertOpen ? (
        <span className="inline-flex items-center gap-1.5">
            <label htmlFor="product-low-stock" className="text-[13px] text-muted">
                {t("productEditor.stock.alertLabel")}
            </label>
            {by ? (
                <AmountInput
                    id="product-low-stock"
                    autoFocus
                    steps={formData.low_stock_threshold}
                    step={by.step}
                    onSteps={(n) => updateField("low_stock_threshold", n)}
                    onBlur={() => setAlertOpen(false)}
                    className={`h-7 w-14 rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] px-2 text-[13px] tabular-nums text-foreground outline-none! focus:border-[var(--foreground)] focus:inset-ring-1 focus:inset-ring-[var(--foreground)] focus:ring-[3px] focus:ring-[var(--pastel-yellow)] ${noSpin}`}
                />
            ) : <input
                id="product-low-stock"
                type="number"
                min={0}
                autoFocus
                value={formData.low_stock_threshold}
                onChange={(e) => updateField("low_stock_threshold", typedWhole(e.target.value) ?? 0)}
                onBlur={() => setAlertOpen(false)}
                className={`h-7 w-14 rounded-lg border border-[var(--card-border)] bg-[var(--card-bg)] px-2 text-[13px] tabular-nums text-foreground outline-none! focus:border-[var(--foreground)] focus:inset-ring-1 focus:inset-ring-[var(--foreground)] focus:ring-[3px] focus:ring-[var(--pastel-yellow)] ${noSpin}`}
            />}
        </span>
    ) : (
        <button type="button" onClick={() => setAlertOpen(true)} className="group inline-flex items-center gap-1.5 text-[13px] text-muted hover:text-foreground">
            <Bell className="h-3.5 w-3.5" aria-hidden />
            <span dir={textDir} className="tabular-nums">
                {t("productEditor.stock.alert", { n: amt(formData.low_stock_threshold) })}
            </span>
            <EditCue label={t("productEditor.edit")} />
        </button>
    );

    return (
        <section className={editorCard}>
            <CardTitle title={t("productEditor.stock.title")} aside={alert} changed={changed} />

            {/* The setup guide lights this field alone, not the card (new-merchant test, 29 Nov). */}
            <div data-guide="product-stock">
                {/* The card's title says it: the label stays for screen readers and the guide. */}
                <label htmlFor="product-stock" className="sr-only">
                    {t("productEditor.stock.qty")}
                </label>
                <div className="flex items-center gap-4">
                    {/* Minus left, plus right in every language, like a number line. */}
                    <div dir="ltr" className={`${fieldBox} h-[46px] w-[180px] shrink-0 justify-between px-1.5`}>
                        <button type="button" onClick={() => setStock(stock - 1)} disabled={bySize || stock <= 0} aria-label={t("products.ed.stockLess")} className={step}>
                            <Minus className="h-4 w-4" />
                        </button>
                        {by ? (
                            <AmountInput
                                id="product-stock"
                                steps={stock}
                                step={by.step}
                                onSteps={(n) => updateField("stock_quantity", n)}
                                readOnly={bySize}
                                placeholder="0"
                                className="w-16 min-w-0 bg-transparent text-center text-[24px] font-bold tabular-nums text-foreground placeholder:text-[var(--foreground-muted)] outline-none!"
                            />
                        ) : <input
                            id="product-stock"
                            // Text with the number keyboard: a number input drops Arabic digits (١٢) without a word.
                            type="text"
                            inputMode="numeric"
                            // 0 shows as the empty field with its "0" placeholder, so 20 never reads "020".
                            value={stock === 0 ? "" : stock}
                            onChange={(e) => {
                                const next = typedWhole(e.target.value);
                                if (next !== null) updateField("stock_quantity", next);
                            }}
                            readOnly={bySize}
                            aria-describedby={bySize ? "product-stock-by-size" : undefined}
                            placeholder="0"
                            className={`w-16 min-w-0 bg-transparent text-center text-[24px] font-bold tabular-nums text-foreground placeholder:text-[var(--foreground-muted)] outline-none! read-only:opacity-80 ${noSpin}`}
                        />}
                        <button type="button" onClick={() => setStock(stock + 1)} disabled={bySize} aria-label={t("products.ed.stockMore")} className={step}>
                            <Plus className="h-4 w-4" />
                        </button>
                    </div>
                    {by && <span className="shrink-0 text-[15px] font-semibold text-muted" data-testid="stock-unit">{unitWord}</span>}
                    {reservedQuantity > 0 && (
                        <p dir={textDir} className="text-left text-[14px] leading-relaxed tabular-nums text-foreground/75">
                            {t("productEditor.stock.available", { n: amt(available) })}
                            <br />
                            {t("productEditor.stock.reserved", { n: amt(reservedQuantity) })}
                        </p>
                    )}
                </div>
                {bySize && (
                    <p id="product-stock-by-size" dir={textDir} className="mt-2 text-left text-xs text-muted">
                        {t("products.ed.stockBySize")}
                    </p>
                )}
            </div>

            {!isNew && available <= formData.low_stock_threshold && (
                <p className={cn("mt-2.5 flex items-center gap-2 text-[13px]", available <= 0 ? "text-rose-700 dark:text-rose-300" : "text-amber-700 dark:text-amber-300")}>
                    <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden />
                    <span dir={textDir}>{available <= 0 ? t("products.ed.outOfStockNote") : t("products.ed.lowStockNote", { n: amt(available) })}</span>
                </p>
            )}

            {!formData.is_supply && (
                <div className="mt-3.5">
                    <p id="store-shows-label" className={fieldLabel}>
                        {t("productEditor.stock.store")}
                    </p>
                    <div className="flex items-center gap-2">
                        <div role="group" aria-labelledby="store-shows-label" className="flex flex-1 gap-1 rounded-xl bg-[var(--background)] p-1">
                            {choices.map((c) => (
                                <button
                                    key={c.id}
                                    type="button"
                                    aria-pressed={shows === c.id}
                                    onClick={() => choose(c.id)}
                                    className={cn(
                                        "h-[30px] flex-1 rounded-lg text-[13px] transition-colors",
                                        // Ink, never the dark theme's red tab colour: red here means sold out only.
                                        shows === c.id
                                            ? c.id === "out"
                                                ? "bg-rose-600 font-semibold text-white"
                                                : "bg-foreground font-semibold text-background shadow-sm"
                                            : "text-foreground/75 hover:text-foreground",
                                    )}
                                >
                                    {c.label}
                                </button>
                            ))}
                        </div>
                        {shows === "own" && (
                            <div className={`${fieldBox} h-[38px] w-[88px] shrink-0 px-2.5`}>
                                {by ? (
                                    <AmountInput
                                        id="storefront-stock"
                                        aria-label={t("productEditor.stock.ownNumber")}
                                        steps={formData.storefront_stock ?? 0}
                                        step={by.step}
                                        onSteps={(n) => updateField("storefront_stock", n)}
                                        className="w-full min-w-0 bg-transparent text-[15px] font-semibold tabular-nums text-foreground outline-none!"
                                    />
                                ) : <input
                                    id="storefront-stock"
                                    type="number"
                                    inputMode="numeric"
                                    min={0}
                                    aria-label={t("productEditor.stock.ownNumber")}
                                    value={formData.storefront_stock ?? 0}
                                    onChange={(e) => updateField("storefront_stock", parseStorefrontStock(e.target.value) ?? 0)}
                                    className={`w-full min-w-0 bg-transparent text-[15px] font-semibold tabular-nums text-foreground outline-none! ${noSpin}`}
                                />}
                                <span className="shrink-0 text-[13px] text-muted">{unitWord}</span>
                            </div>
                        )}
                    </div>
                    <p dir={textDir} className={cn("mt-1.5 text-left text-[14px] tabular-nums", shows === "out" ? "text-rose-700 dark:text-rose-300" : "text-foreground/80")}>
                        {hint}
                    </p>
                </div>
            )}
        </section>
    );
}
