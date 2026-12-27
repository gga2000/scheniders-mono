"use client";

import { priceForStep, pricePerUnit } from "@scheniders/shared";
import { AlertTriangle, Pencil } from "lucide-react";
import type { ReactNode } from "react";
import { BIG_DIGITS } from "@/components/mobile/shell/phone-look";
import { PhoneActionSheet } from "@/components/mobile/shell/phone-action-sheet";
import { PhoneNumberSheet } from "@/components/mobile/shell/phone-number-sheet";
import { AmountInput } from "@/components/products/amount-input";
import type { usePriceState } from "@/components/products/editor/use-price-state";
import type { ProductEditorPageModel } from "@/components/products/editor/use-product-editor-page";
import type { useStockState } from "@/components/products/editor/use-stock-state";
import { useLanguage } from "@/hooks/use-language";
import { cn, formatCount } from "@/lib/utils";
import { EditSheet } from "./edit-sheet";
import { useLast } from "./use-last";

/** The numbers a merchant types with the big keys. */
export type ProductNumber = "price" | "compare" | "cost" | "floor" | "stock" | "alert" | "own";

/** Prices here are thousands: «35» is most likely 35,000, so anything under this is asked about. */
const SMALL_PRICE = 1000;

interface TileProps {
    label: string;
    value: string;
    unit: string;
    /** Under the number: what it means. */
    note?: ReactNode;
    refused?: string | null;
    disabled?: boolean;
    onClick: () => void;
    guide: string;
}

function NumberTile({ label, value, unit, note, refused, disabled, onClick, guide }: TileProps) {
    return (
        <button
            type="button"
            onClick={onClick}
            disabled={disabled}
            data-guide={guide}
            id={guide}
            className={cn("flex min-h-[124px] min-w-0 flex-col rounded-[24px] px-4 py-3.5 text-start active:scale-[0.99]", refused ? "bg-red-500/[0.08] ring-2 ring-red-600/50" : "bg-foreground/[0.045]")}
        >
            <span className="flex w-full items-center justify-between gap-2 text-[14px] font-bold text-[var(--foreground-muted)]">{label}{!disabled && <Pencil className="h-4 w-4 shrink-0" aria-hidden="true" />}</span>
            <span className="mt-auto flex max-w-full items-baseline gap-1.5 pt-1">
                <span className={cn(BIG_DIGITS, "truncate text-[34px] font-bold leading-[1.15] tracking-tight text-foreground")}>{value}</span>
                <span className="shrink-0 text-[14px] font-bold text-[var(--foreground-muted)]">{unit}</span>
            </span>
            <span className="min-h-5 text-[14px] font-semibold leading-snug">{refused ? <span role="alert" className="text-red-700 dark:text-red-300">{refused}</span> : note}</span>
        </button>
    );
}

interface ProductNumbersProps {
    p: ProductEditorPageModel;
    price: ReturnType<typeof usePriceState>;
    stock: ReturnType<typeof useStockState>;
    onOpen: (number: ProductNumber) => void;
    onSizes: () => void;
}

/** The two numbers a shop changes every day, big. */
export function ProductNumbers({ p, price, stock, onOpen, onSizes }: ProductNumbersProps) {
    const { t } = useLanguage();
    const { formData, readOnly, hasStock, product } = p;
    const perUnit = price.by ? ` / ${t(`sellUnit.${price.by.unit}`)}` : "";
    const reserved = product?.reserved_quantity ?? 0;
    const low = p.mode === "edit" && stock.available <= formData.low_stock_threshold;
    const refusal = p.refusedWith("price");

    const stockNote = stock.bySize ? <span className="text-[var(--foreground-muted)]">{t("phone.product.sizesTotal")}</span>
        : reserved > 0 ? <span className={low ? "text-red-700 dark:text-red-300" : "text-[var(--foreground-muted)]"}>{t("productEditor.stock.available", { n: stock.amt(stock.available) })}</span>
        : low ? <span className="text-red-700 dark:text-red-300">{t(stock.available <= 0 ? "phone.products.out" : "phone.products.low")}</span>
        : null;

    return (
        <div className={cn("grid gap-2.5", hasStock && "grid-cols-[minmax(0,3fr)_minmax(0,2fr)]")}>
            {formData.is_supply ? (
                <NumberTile guide="product-price" label={t("products.ed.cost")} value={formatCount(formData.cost || 0)} unit={t("products.ed.iqd")} disabled={readOnly} onClick={() => onOpen("cost")} />
            ) : (
                <NumberTile
                    guide="product-price"
                    label={t("products.ed.price")}
                    value={formatCount(price.shown(formData.price || 0))}
                    unit={`${t("products.ed.iqd")}${perUnit}`}
                    refused={refusal && formData.price <= 0 ? refusal : null}
                    note={price.profit && <span className={price.profit.loss ? "text-red-700 dark:text-red-300" : "text-emerald-700 dark:text-emerald-300"}>{price.profit.text}</span>}
                    disabled={readOnly}
                    onClick={() => onOpen("price")}
                />
            )}
            {hasStock && <NumberTile guide="product-stock" label={t("productEditor.stock.title")} value={stock.amt(stock.stock)} unit={price.by ? stock.unitWord : ""} note={stockNote} disabled={readOnly && !stock.bySize} onClick={() => (stock.bySize ? onSizes() : onOpen("stock"))} />}
        </div>
    );
}

interface ProductNumberSheetProps {
    p: ProductEditorPageModel;
    price: ReturnType<typeof usePriceState>;
    stock: ReturnType<typeof useStockState>;
    open: ProductNumber | null;
    onClose: () => void;
    /** A price under 1,000 was typed: the page asks about it. */
    onSmallPrice: () => void;
}

/** One number at a time over the page, with keys the size of a thumb. */
export function ProductNumberSheet({ p, price, stock, open, onClose, onSmallPrice }: ProductNumberSheetProps) {
    const { t } = useLanguage();
    const { formData, updateField } = p;
    const which = useLast(open);
    if (!which) return null;

    const { by } = price;
    const iqd = by ? `${t("products.ed.iqd")} / ${t(`sellUnit.${by.unit}`)}` : t("products.ed.iqd");
    const kept = (typed: number) => (by ? priceForStep(typed, by.step) : typed);
    const money = (title: string, field: "price" | "compare_at_price" | "cost" | "floor_price", hint?: (typed: number) => ReactNode) => ({
        title, value: price.shown(formData[field] || 0), unit: iqd, thousands: true, hint, set: (typed: number) => updateField(field, kept(typed)),
    });
    const count = (title: string, field: "stock_quantity" | "low_stock_threshold" | "storefront_stock", hint?: string) => ({
        title, value: formData[field] ?? 0, unit: stock.unitWord, digits: 6, thousands: false, hint: hint ? () => hint : undefined, set: (typed: number) => updateField(field, typed), steps: (steps: number) => updateField(field, steps),
    });
    const smallPrice = (typed: number) => (typed > 0 && typed < SMALL_PRICE ? t("productEditor.price.thousands", { price: formatCount(typed * 1000) }) : null);
    const reserved = p.product?.reserved_quantity ?? 0;
    const pads = {
        price: money(t("products.ed.price"), "price", smallPrice),
        compare: money(t("products.ed.compareAt"), "compare_at_price", (typed) => (typed > price.shown(formData.price) && formData.price > 0 ? t("productEditor.price.discount", { amount: formatCount(typed - price.shown(formData.price)), pct: String(Math.round(((typed - price.shown(formData.price)) / typed) * 100)) }) : null)),
        cost: money(t("products.ed.cost"), "cost", () => t("productEditor.price.costHint")),
        floor: money(t("floor.label"), "floor_price", (typed) => (typed > 0 && formData.price > 0 && kept(typed) > formData.price ? t("floor.overPrice") : t("floor.hint"))),
        stock: count(t("productEditor.stock.qty"), "stock_quantity", reserved > 0 ? t("productEditor.stock.reserved", { n: stock.amt(reserved) }) : undefined),
        alert: count(t("productEditor.stock.alertLabel"), "low_stock_threshold"),
        own: count(t("productEditor.stock.ownNumber"), "storefront_stock"),
    };
    const pad = pads[which];

    // Sold by the kilo, a count has a fraction: the phone's own keys, which have the dot.
    if (by && "steps" in pad) {
        return (
            <EditSheet open={open !== null} onClose={onClose} title={pad.title}>
                <label className="flex min-h-[116px] items-center justify-center gap-2 rounded-[24px] bg-foreground/[0.045]">
                    <span className="sr-only">{pad.title}</span>
                    <AmountInput autoFocus steps={pad.value} step={by.step} onSteps={pad.steps} placeholder="0" className={cn(BIG_DIGITS, "w-40 bg-transparent text-center text-[48px] font-bold text-foreground shadow-none! outline-none! ring-0!")} />
                    <span className="text-[18px] font-bold text-[var(--foreground-muted)]">{pad.unit}</span>
                </label>
                {pad.hint && <p className="pt-3 text-center text-[15px] font-medium text-[var(--foreground-muted)]">{pad.hint()}</p>}
            </EditSheet>
        );
    }
    return (
        <PhoneNumberSheet
            open={open !== null}
            onClose={onClose}
            kind={which}
            title={pad.title}
            value={pad.value}
            unit={pad.unit}
            digits={"digits" in pad ? pad.digits : undefined}
            thousands={pad.thousands}
            hint={pad.hint}
            onDone={(typed) => {
                pad.set(typed);
                if (which === "price" && typed > 0 && typed < SMALL_PRICE) onSmallPrice();
            }}
        />
    );
}

/** «35» or 35,000: one of two answers before it is saved. */
export function SmallPriceSheet({ p, open, onClose }: { p: ProductEditorPageModel; open: boolean; onClose: () => void }) {
    const { t } = useLanguage();
    const { formData, updateField, soldByUnit } = p;
    const typed = soldByUnit ? pricePerUnit(formData.price, soldByUnit.step) : formData.price;
    const shown = useLast(open ? typed : null) ?? typed;
    return (
        <PhoneActionSheet open={open} onClose={onClose} title={t("productEditor.bar.checkPrice")} data-testid="phone-small-price">
            <p className="flex items-center gap-2.5 px-1 pb-4 text-[16px] font-medium leading-relaxed text-foreground">
                <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />{t("productEditor.price.checkFirst", { price: formatCount(shown) })}
            </p>
            <button type="button" onClick={() => { updateField("price", formData.price * 1000); onClose(); }} className="min-h-[60px] w-full rounded-[22px] bg-foreground text-[19px] font-extrabold text-background active:scale-[0.99]">
                {t("productEditor.price.thousands", { price: formatCount(shown * 1000) })}
            </button>
            <button type="button" onClick={() => { p.keepSmallPrice(); onClose(); }} className="mt-2 min-h-[56px] w-full rounded-[22px] bg-foreground/[0.06] text-[17px] font-bold text-foreground active:scale-[0.99]">
                {t("productEditor.price.keepSmall", { price: formatCount(shown) })}
            </button>
        </PhoneActionSheet>
    );
}
