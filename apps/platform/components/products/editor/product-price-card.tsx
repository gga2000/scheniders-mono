"use client";

import { useEffect, useRef, useState } from "react";
import { Store } from "lucide-react";
import type { ProductEditorFormData } from "@/hooks/use-product-editor";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn, formatCount } from "@/lib/utils";
import { IqdInput } from "./iqd-input";
import { SellUnitFields } from "./sell-unit-fields";
import { FloorPriceField } from "./floor-price-field";
import { UnitPriceInput } from "./unit-price-input";
import { pricePerUnit, productSoldBy } from "@scheniders/shared";
import { CardTitle, EditCue, FieldError, editorCard, fieldBox, fieldLabel, invalidBox } from "./editor-card";

interface ProductPriceCardProps {
    formData: ProductEditorFormData;
    updateField: <K extends keyof ProductEditorFormData>(field: K, value: ProductEditorFormData[K]) => void;
    profitAmount: number | null;
    discountPercentage: number | null;
    /** Cost and profit are for admins only (products.manage). */
    showCost: boolean;
    /** «آخر سعر», the lowest price staff may give: set by whoever may set the price. */
    showFloor?: boolean;
    /** A save was refused for the price: its box turns red, with what to do under it, until a price is typed. */
    priceError?: string | null;
    /** Opens the row that holds the website price, when one overrides this price on the store. */
    onWebsitePrice?: () => void;
    /** A value in this card changed and is not saved yet. */
    changed?: boolean;
    /** The price is under 1,000 and nobody said it is right yet; `asked` once a save waited on it. */
    shortPrice?: { asked: boolean; onKeep: () => void } | null;
    /** Shows «تنباع بـ» (piece, kilo, metre, litre); the string says why it cannot change now. Undefined = not offered.
     *  `stickersFor`: the saved product whose check stickers can be printed. */
    sellUnit?: { lockedReason: string | null; stickersFor?: string };
}

/**
 * The selling price, big and always open. Before-discount and cost rarely
 * change (one price change in 60 days, 6 shops), so they fold into one line
 * that opens with «عدّل» (Ali, 7 Dec). A supply has no selling price: its cost
 * is the one number.
 */
export function ProductPriceCard({ formData, updateField, profitAmount, discountPercentage, showCost, showFloor = false, priceError = null, onWebsitePrice, changed, shortPrice = null, sellUnit }: ProductPriceCardProps) {
    const { t } = useLanguage();
    const textDir = useTextDir();
    const [open, setOpen] = useState(false);
    // While the price is being typed it passes through 3, 35, 350: the «تقصد …؟» line waits until the box is left.
    const [typingPrice, setTypingPrice] = useState(false);
    // The summary line and the open fields swap places, so focus follows: into the first box on open,
    // back to the line on close (it fell to the page when the pressed button left).
    const summaryRef = useRef<HTMLButtonElement>(null);
    const focusAfter = useRef<"in" | "out" | null>(null);
    const toggleExtras = (next: boolean) => {
        focusAfter.current = next ? "in" : "out";
        setOpen(next);
    };
    useEffect(() => {
        if (focusAfter.current === "in") document.getElementById("product-compare-at")?.focus();
        if (focusAfter.current === "out") summaryRef.current?.focus();
        focusAfter.current = null;
    }, [open]);
    // Sold by the kilo (idea 18): the boxes show and take the price of one kilo; the stored price is one step's.
    const by = productSoldBy(formData);
    const shown = (stepPrice: number) => (by && stepPrice > 0 ? pricePerUnit(stepPrice, by.step) : stepPrice);
    const perUnit = by ? ` / ${t(`sellUnit.${by.unit}`)}` : "";
    const iqd = <span className="shrink-0 pt-2 text-[15px] font-medium text-muted">{t("products.ed.iqd")}{perUnit}</span>;
    // The example is light type: a grey bold number read as a price already set.
    const big = "max-w-full bg-transparent text-[32px] font-bold tabular-nums text-foreground placeholder:text-[var(--foreground-muted)]/80 placeholder:font-normal outline-none!";

    if (formData.is_supply) {
        return (
            <section className={editorCard}>
                <CardTitle title={t("products.ed.costPricing")} changed={changed} />
                <label htmlFor="product-cost" className={fieldLabel}>
                    {t("products.ed.cost")} <span className="text-rose-500">*</span>
                </label>
                <div onClick={() => document.getElementById("product-cost")?.focus()} className={`${fieldBox} h-[62px] cursor-text gap-1.5 px-4`}>
                    <IqdInput id="product-cost" autoWidth value={formData.cost || 0} onChange={(v) => updateField("cost", v)} className={big} />
                    {iqd}
                </div>
            </section>
        );
    }

    const refused = !!priceError && formData.price <= 0;
    const before = shown(formData.compare_at_price);
    const cost = showCost ? shown(formData.cost) : 0;
    const floor = showFloor ? shown(formData.floor_price) : 0;
    const anyExtra = before > 0 || cost > 0 || floor > 0;
    const profitShown = profitAmount === null ? null : by ? Math.round(profitAmount / by.step) : profitAmount;
    const profit =
        showCost && profitShown !== null && formData.price > 0 ? (
            <span
                dir={textDir}
                className={cn(
                    "rounded-full px-2.5 py-0.5 text-[13px] font-semibold tabular-nums",
                    profitShown < 0
                        ? "bg-rose-50 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300"
                        : "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
                )}
            >
                {by
                    ? t(profitShown < 0 ? "sellUnit.loss" : "sellUnit.profit", { amount: formatCount(Math.abs(profitShown)), unit: t(`sellUnit.${by.unit}`) })
                    : profitShown < 0
                    ? t("productEditor.price.loss", { amount: formatCount(-profitShown) })
                    : t("productEditor.price.profit", { amount: formatCount(profitShown) })}
            </span>
        ) : null;
    const extrasTitle = showFloor ? t("floor.extras") : showCost ? t("productEditor.price.extras") : t("productEditor.price.extrasNoCost");
    const saved = showCost ? (
        t("productEditor.price.summary", { before: before > 0 ? formatCount(before) : "-", cost: cost > 0 ? formatCount(cost) : "-" })
    ) : (
        t("productEditor.price.summaryNoCost", { before: before > 0 ? formatCount(before) : "-" })
    );
    const summary = !anyExtra ? (
        <>
            {extrasTitle} <span className="text-muted">· {t("productEditor.price.optional")}</span>
        </>
    ) : floor > 0 ? (
        `${saved} · ${t("floor.line", { price: formatCount(floor) })}`
    ) : (
        saved
    );

    return (
        <section className={editorCard}>
            {/* The title names the box: a second «سعر البيع» line over it only took height. */}
            <CardTitle title={t("products.ed.price")} aside={profit} required changed={changed} />
            {/* The setup guide lights this field alone, not the card (new-merchant test, 29 Nov). */}
            <div data-guide="product-price">
                <label htmlFor="product-price" className="sr-only">
                    {t("products.ed.price")}
                </label>
                {/* The unit sits right after the number; a click anywhere in the box still lands in it. */}
                <div
                    onClick={() => document.getElementById("product-price")?.focus()}
                    onFocus={() => setTypingPrice(true)}
                    onBlur={() => setTypingPrice(false)}
                    className={cn(fieldBox, "h-[62px] cursor-text gap-1.5 px-4", refused && invalidBox)}
                >
                    <UnitPriceInput
                        by={by}
                        id="product-price"
                        aria-required
                        autoWidth
                        // An example in the real range says it is whole dinars (57 of 59 prices are 1,000 or more, 10 Dec).
                        placeholder={t("productEditor.price.example")}
                        value={formData.price || 0}
                        onChange={(v) => updateField("price", v)}
                        aria-invalid={refused || undefined}
                        aria-describedby={refused ? "product-price-error" : undefined}
                        className={big}
                    />
                    {iqd}
                </div>
                {refused && priceError && <FieldError id="product-price-error" message={priceError} />}
                {/* Prices here are thousands (57 of 59 products are 1,000+): «35» is most likely 35,000. One tap fixes it,
                    nothing changes on its own; a save waits for one of the two answers (a dropped «000» went live at 35 IQD). */}
                {shortPrice && (shortPrice.asked || !typingPrice) && (
                    <div className={cn("mt-2 flex flex-wrap items-center gap-2", shortPrice.asked && "rounded-xl bg-amber-50 p-2.5 dark:bg-amber-500/10")}>
                        {shortPrice.asked && (
                            <span role="alert" dir={textDir} className="w-full text-left text-[14px] font-medium text-amber-900 dark:text-amber-200">
                                {t("productEditor.price.checkFirst", { price: formatCount(shown(formData.price)) })}
                            </span>
                        )}
                        <button
                            type="button"
                            onClick={() => updateField("price", formData.price * 1000)}
                            className="inline-flex h-8 items-center rounded-full bg-amber-100 px-3 text-[13px] font-semibold text-amber-900 hover:bg-amber-200 dark:bg-amber-500/20 dark:text-amber-100"
                        >
                            <span dir={textDir}>{t("productEditor.price.thousands", { price: formatCount(shown(formData.price) * 1000) })}</span>
                        </button>
                        <button
                            type="button"
                            onClick={shortPrice.onKeep}
                            className="inline-flex h-8 items-center rounded-full px-3 text-[13px] font-semibold text-foreground/75 hover:bg-[var(--background)] hover:text-foreground"
                        >
                            <span dir={textDir}>{t("productEditor.price.keepSmall", { price: formatCount(shown(formData.price)) })}</span>
                        </button>
                    </div>
                )}
                {/* The store checkout charges the website price when one is set: say so right under the
                    price it replaces (it sat in «خيارات أكثر» with nothing here to tell). */}
                {!!formData.website_price && formData.website_price !== formData.price && (
                    <p className="mt-2 flex w-fit items-center gap-1.5 text-[13px] text-foreground">
                        <Store aria-hidden className="h-3.5 w-3.5 shrink-0 text-muted" />
                        <span dir={textDir}>{t("productEditor.price.website", { price: formatCount(formData.website_price) })}</span>
                        {onWebsitePrice && (
                            <button type="button" onClick={onWebsitePrice} className="group">
                                <EditCue label={t("productEditor.edit")} />
                            </button>
                        )}
                    </p>
                )}
            </div>

            {!open ? (
                <button
                    ref={summaryRef}
                    type="button"
                    onClick={() => toggleExtras(true)}
                    aria-expanded={false}
                    aria-controls="product-price-extras"
                    className="group mt-3 flex w-full items-center justify-between gap-3 rounded-xl bg-[var(--background)] px-3.5 py-2.5 text-left text-[14px] hover:bg-[var(--card-border)]/50 transition-colors"
                >
                    <span dir={textDir} className="min-w-0 truncate tabular-nums text-foreground/85">{summary}</span>
                    <EditCue label={anyExtra ? t("productEditor.edit") : t("productEditor.add")} />
                </button>
            ) : (
                <div id="product-price-extras" className="mt-3 rounded-xl bg-[var(--background)] p-3.5">
                    <div className="mb-2.5 flex items-center justify-between">
                        <span dir={textDir} className="text-[13px] font-semibold text-foreground">{extrasTitle}</span>
                        <button
                            type="button"
                            onClick={() => toggleExtras(false)}
                            aria-expanded
                            aria-controls="product-price-extras"
                            className="group"
                        >
                            <EditCue label={t("productEditor.close")} open />
                        </button>
                    </div>
                    <div className="flex gap-3">
                        <div className="min-w-0 flex-1">
                            <label htmlFor="product-compare-at" className={fieldLabel}>
                                {t("products.ed.compareAt")}
                            </label>
                            <div className={`${fieldBox} h-11 px-3.5`}>
                                <UnitPriceInput
                                    by={by}
                                    id="product-compare-at"
                                    value={formData.compare_at_price || 0}
                                    onChange={(v) => updateField("compare_at_price", v)}
                                    className="min-w-0 flex-1 bg-transparent text-[16px] tabular-nums text-foreground placeholder:text-[var(--foreground-muted)] outline-none!"
                                />
                                <span className="shrink-0 text-[13px] text-muted">{t("products.ed.iqd")}</span>
                            </div>
                        </div>
                        {showCost && (
                            <div className="min-w-0 flex-1">
                                <label htmlFor="product-cost" className={fieldLabel}>
                                    {t("products.ed.cost")} <span className="font-normal text-muted">{t("productEditor.price.costHint")}</span>
                                </label>
                                <div className={`${fieldBox} h-11 px-3.5`}>
                                    <UnitPriceInput
                                        by={by}
                                        id="product-cost"
                                        value={formData.cost || 0}
                                        onChange={(v) => updateField("cost", v)}
                                        className="min-w-0 flex-1 bg-transparent text-[16px] tabular-nums text-foreground placeholder:text-[var(--foreground-muted)] outline-none!"
                                    />
                                    <span className="shrink-0 text-[13px] text-muted">{t("products.ed.iqd")}</span>
                                </div>
                            </div>
                        )}
                    </div>
                    {showFloor && (
                        <FloorPriceField
                            by={by}
                            value={formData.floor_price || 0}
                            price={formData.price}
                            cost={showCost ? formData.cost : 0}
                            hasSizes={formData.variants.length > 0}
                            onChange={(v) => updateField("floor_price", v)}
                        />
                    )}
                    {discountPercentage !== null && (
                        <p dir={textDir} className="mt-2.5 text-left text-[14px] tabular-nums text-foreground/85">
                            {t("productEditor.price.discount", { amount: formatCount(before - shown(formData.price)), pct: String(discountPercentage) })}
                        </p>
                    )}
                </div>
            )}
            {sellUnit && <SellUnitFields formData={formData} updateField={updateField} lockedReason={sellUnit.lockedReason} stickersFor={sellUnit.stickersFor} />}
        </section>
    );
}
