"use client";

import { ChevronDown, Layers, Loader2, Minus, PackageSearch, Plus, TriangleAlert, Zap } from "lucide-react";
import { memo, useDeferredValue, type ReactNode } from "react";
import { ThumbImg } from "@scheniders/ui/thumb-img";
import { balooDigits } from "@/app/fonts/baloo";
import { DOCK_GOLD, goldStyle, PhoneDock } from "@/components/mobile/shell/phone-dock";
import { PhoneEmpty } from "@/components/mobile/shell/phone-empty";
import { BIG_DIGITS } from "@/components/mobile/shell/phone-look";
import { PhoneSearchField } from "@/components/mobile/shell/phone-search-field";
import { PhoneSheet } from "@/components/mobile/shell/phone-sheet";
import { PhoneStepper } from "@/components/mobile/shell/phone-stepper";
import { MatchedName, unitLine, useStockLeft } from "@/components/orders/product-picker-parts";
import { pickerLineKey, type PickerLine, type ProductPickerModel } from "@/components/orders/use-product-picker";
import { useLanguage } from "@/hooks/use-language";
import { useLineAmount } from "@/hooks/use-line-amount";
import { sellableVariants } from "@/lib/orders/order-catalogue";
import type { Product } from "@/lib/supabase";
import { cn, formatIQD } from "@/lib/utils";

/** Drawn with the sheet itself; the rest of a long list follows once the sheet is up. */
const FIRST_ROWS = 24;
/** Rows out of sight are not laid out until they come near. */
const ROW = "rounded-[22px] p-2 [contain-intrinsic-size:auto_84px] [content-visibility:auto]";
const PICKED = "bg-foreground/[0.06]";
const ADD = "grid h-11 w-11 shrink-0 place-items-center rounded-full bg-foreground text-background [&_svg]:h-5 [&_svg]:w-5";

/** Products for an order on a phone: search on top, photos under it, a tap adds one, and what is picked so far waits at the bottom. */
export function PhoneProductPicker({ open, picker }: { open: boolean; picker: ProductPickerModel }) {
    const { t } = useLanguage();
    const { search, setSearch, isSearching, totalShown, totalSelected, close } = picker;
    return (
        <PhoneSheet
            open={open}
            onClose={close}
            title={t("orders.productPicker.title")}
            className={cn(balooDigits.variable, "h-[94dvh] max-h-[94dvh]")}
            pinned={
                <div className="px-4 pb-2.5">
                    <PhoneSearchField on="sheet" value={search} onChange={setSearch} placeholder={t("orders.productPicker.search")} clearLabel={t("orders.productPicker.clearSearch")} />
                    {isSearching && totalShown > 0 && <p role="status" className="px-1 pt-2 text-[14px] font-medium text-[var(--foreground-muted)]" data-testid="picker-count">{t("orders.productPicker.results", { count: totalShown })}</p>}
                </div>
            }
            bodyClassName="px-2.5"
            footer={totalSelected > 0 && <PickerDock picker={picker} />}
            data-testid="phone-product-picker"
        >
            <PickerList picker={picker} />
        </PhoneSheet>
    );
}

function PickerDock({ picker: { totalPieces, totalValue, confirm } }: { picker: ProductPickerModel }) {
    const { t } = useLanguage();
    return (
        <PhoneDock>
            <div className="flex items-center gap-3">
                <div className="min-w-0 ps-2" data-testid="picker-summary">
                    <p className="text-[14px] font-bold leading-snug text-white/70">{t("orders.productPicker.pieces", { count: totalPieces })}</p>
                    <bdi className={cn(BIG_DIGITS, "block whitespace-nowrap text-[22px] font-bold leading-tight")}>{formatIQD(totalValue)}</bdi>
                </div>
                <button type="button" onClick={confirm} className={DOCK_GOLD} style={goldStyle} data-testid="picker-confirm">{t("phone.picker.add")}</button>
            </div>
        </PhoneDock>
    );
}

function PickerList({ picker }: { picker: ProductPickerModel }) {
    const { t } = useLanguage();
    const { search, setSearch, tokens, isSearching, pending, failed, refetch, mainProducts, fillerProducts, unitsSold, totalShown, setFillerOpen, fillerExpanded, selectedFillerCount, lines, expanded, toggleProduct, setQuantity, setOpenBox } = picker;
    const main = useDeferredValue(mainProducts, mainProducts.slice(0, FIRST_ROWS));

    if (failed) return <PhoneEmpty name="picker-failed" icon={TriangleAlert} title={t("phone.products.loadFailed")} action={{ label: t("phone.home.retry"), onClick: refetch }} alert />;
    if (pending) return <div className="grid place-items-center py-20"><Loader2 className="h-7 w-7 animate-spin text-[var(--foreground-muted)]" aria-label={t("common.loading")} /></div>;
    if (totalShown === 0) {
        return (
            <PhoneEmpty
                name="picker-none"
                icon={PackageSearch}
                title={t(isSearching ? "orders.productPicker.noProducts" : "phone.products.none")}
                text={isSearching ? `«${search.trim()}»` : undefined}
                action={isSearching ? { label: t("phone.products.clearSearch"), onClick: () => setSearch("") } : undefined}
            />
        );
    }

    const row = (product: Product) => {
        const sizes = sellableVariants(product).length;
        const shared = { product, tokens, onQuantity: setQuantity };
        // Only a product with sizes looks at every picked line; any other row waits for its own.
        return sizes > 0
            ? <SizedRow key={product.id} {...shared} lines={lines} open={expanded.has(product.id)} onToggle={toggleProduct} />
            : <PlainRow key={product.id} {...shared} line={lines.get(product.id)} onOpenBox={setOpenBox} />;
    };
    const sold = isSearching ? 0 : main.filter((product) => (unitsSold?.get(product.id) ?? 0) > 0).length;

    return (
        <>
            {sold > 0 && <PartTitle icon={<Zap />}>{t("orders.productPicker.top")}</PartTitle>}
            <ul className="space-y-1">{(sold > 0 ? main.slice(0, sold) : main).map(row)}</ul>
            {sold > 0 && main.length > sold && (
                <>
                    <PartTitle>{t("orders.productPicker.rest")}</PartTitle>
                    <ul className="space-y-1">{main.slice(sold).map(row)}</ul>
                </>
            )}
            {fillerProducts.length > 0 && (
                <div className="pt-3">
                    <button type="button" onClick={() => setFillerOpen(!fillerExpanded)} aria-expanded={fillerExpanded} className="flex min-h-[64px] w-full items-center gap-3 rounded-[22px] bg-foreground/[0.045] p-2.5 text-start active:bg-foreground/[0.09]">
                        <span aria-hidden="true" className="grid h-11 w-11 shrink-0 place-items-center rounded-[14px] bg-foreground/[0.06]"><Layers className="h-5 w-5" /></span>
                        <span className="min-w-0 flex-1">
                            <span className="block text-[17px] font-bold leading-snug text-foreground">{t("orders.productPicker.fillerGroup")}</span>
                            <span className="block text-[14px] leading-snug text-[var(--foreground-muted)]">{t("orders.productPicker.fillerHint")}</span>
                        </span>
                        <span className={cn("grid h-7 min-w-7 shrink-0 place-items-center rounded-full px-2 text-[14px] font-bold tabular-nums", selectedFillerCount > 0 ? "bg-foreground text-background" : "text-[var(--foreground-muted)]")}>{selectedFillerCount || fillerProducts.length}</span>
                        <ChevronDown className={cn("h-5 w-5 shrink-0 text-[var(--foreground-muted)] transition-transform", fillerExpanded && "rotate-180")} aria-hidden="true" />
                    </button>
                    {fillerExpanded && <ul className="mt-1.5 space-y-1">{fillerProducts.map(row)}</ul>}
                </div>
            )}
        </>
    );
}

function PartTitle({ icon, children }: { icon?: ReactNode; children: ReactNode }) {
    return <h3 className="flex items-center gap-1.5 px-2 pb-1.5 pt-3 text-[14px] font-bold text-[var(--foreground-muted)] first:pt-0 [&_svg]:h-4 [&_svg]:w-4">{icon}{children}</h3>;
}

function PickerPhoto({ product }: { product: Product }) {
    return product.image_url
        ? <ThumbImg src={product.image_url} size={64} alt="" loading="lazy" decoding="async" className="h-16 w-16 shrink-0 rounded-[16px] bg-foreground/[0.06] object-cover" />
        : <span aria-hidden="true" className="grid h-16 w-16 shrink-0 place-items-center rounded-[16px] bg-foreground/[0.06] text-[24px] font-bold text-[var(--foreground-muted)]">{product.name.trim().charAt(0)}</span>;
}

const STOCK_TONE = { ok: "text-[var(--foreground-muted)]", low: "text-amber-800 dark:text-amber-300", out: "text-red-700 dark:text-red-300" };

/** The name over its price and what is left. The control at the end keeps its height, so a row never grows under the thumb that picks it. */
function RowText({ product, tokens, detail, control }: { product: Product; tokens: string[]; detail?: ReactNode; control: ReactNode }) {
    const amount = useLineAmount();
    const stock = useStockLeft()(product);
    return (
        <span className="min-w-0 flex-1">
            <span dir="auto" className="text-page-side line-clamp-2 text-[16px] font-bold leading-snug text-foreground" data-testid="picker-name"><MatchedName name={product.name} tokens={tokens} /></span>
            <span className="flex min-h-11 items-center justify-between gap-2">
                <span className="min-w-0 leading-tight">
                    <bdi className="block truncate text-[15px] font-bold tabular-nums text-foreground">{amount.price(unitLine(product, 1))}</bdi>
                    <span className={cn("block truncate text-[13px] font-semibold tabular-nums", detail ? "text-[var(--foreground-muted)]" : STOCK_TONE[stock.tone])}>
                        {detail ?? (!product.is_filler && <><span data-testid="picker-stock">{stock.label}</span>{stock.openBox && <span data-testid="picker-open-box"> · {stock.openBox.label}</span>}</>)}
                    </span>
                </span>
                {control}
            </span>
        </span>
    );
}

interface RowProps {
    product: Product;
    tokens: string[];
    onQuantity: ProductPickerModel["setQuantity"];
}

const PlainRow = memo(function PlainRow({ product, tokens, line, onQuantity, onOpenBox }: RowProps & { line: PickerLine | undefined; onOpenBox: ProductPickerModel["setOpenBox"] }) {
    const { t } = useLanguage();
    const amount = useLineAmount();
    const quantity = line?.quantity ?? 0;
    const add = () => onQuantity(product, null, quantity + 1);
    const openBoxes = product.open_box_quantity ?? 0;
    return (
        <li data-testid="picker-row" data-picked={line ? "" : undefined} className={cn("relative", ROW, line && PICKED)}>
            <div className="flex items-center gap-3">
                <PickerPhoto product={product} />
                <RowText
                    product={product}
                    tokens={tokens}
                    control={line ? (
                        <PhoneStepper
                            className="relative z-10 bg-[var(--card-bg)]"
                            value={amount.stepper(unitLine(product, quantity))}
                            last={quantity === 1}
                            onLess={() => onQuantity(product, null, quantity - 1)}
                            onMore={add}
                            labels={{ less: t("orderWindow.items.less"), more: t("orderWindow.items.more"), remove: t("orderDetail.deleteItem") }}
                            data-testid="picker-line-qty"
                        />
                    ) : (
                        // The button covers the row: a tap anywhere on a product adds it.
                        <button type="button" onClick={add} aria-label={t("orders.quickAdd.add", { name: product.name })} className={cn(ADD, "after:absolute after:inset-0 after:rounded-[22px] active:after:bg-foreground/[0.06]")}>
                            <Plus aria-hidden="true" />
                        </button>
                    )}
                />
            </div>
            {/* Asked only where the shop has opened boxes to sell. */}
            {line && (openBoxes > 0 || line.isOpenBox) && (
                <div role="group" className="mt-2 grid grid-cols-2 gap-1.5">
                    {[false, true].map((isOpenBox) => (
                        <button
                            key={String(isOpenBox)}
                            type="button"
                            aria-pressed={line.isOpenBox === isOpenBox}
                            onClick={() => onOpenBox(product.id, isOpenBox)}
                            className={cn("min-h-11 rounded-[14px] px-2 text-[15px] font-bold", line.isOpenBox === isOpenBox ? "bg-foreground text-background" : "bg-[var(--card-bg)] text-foreground")}
                        >
                            {isOpenBox ? `${t("orderDetail.openBox")}${openBoxes > 0 ? ` (${openBoxes})` : ""}` : t("orderDetail.newBox")}
                        </button>
                    ))}
                </div>
            )}
        </li>
    );
});

const SizedRow = memo(function SizedRow({ product, tokens, lines, open, onToggle, onQuantity }: RowProps & { lines: ProductPickerModel["lines"]; open: boolean; onToggle: ProductPickerModel["toggleProduct"] }) {
    const { t } = useLanguage();
    const sizes = sellableVariants(product).map((size) => ({ size, quantity: lines.get(pickerLineKey(product.id, size.id))?.quantity ?? 0 }));
    const picked = sizes.reduce((sum, { quantity }) => sum + quantity, 0);
    return (
        <li data-testid="picker-variant-product" className={cn(ROW, (open || picked > 0) && PICKED)}>
            <button type="button" onClick={() => onToggle(product)} aria-expanded={open} className="flex w-full items-center gap-3 text-start">
                <PickerPhoto product={product} />
                <RowText
                    product={product}
                    tokens={tokens}
                    detail={picked > 0
                        ? <span data-testid="picker-variant-line">{sizes.filter(({ quantity }) => quantity > 0).map(({ size, quantity }) => `${size.name} ×${quantity}`).join("، ")}</span>
                        : t(open ? "orders.productPicker.pickVariant" : "orders.productPicker.variantCount", { count: sizes.length })}
                    control={
                        <span aria-hidden="true" className={cn("grid h-11 min-w-11 shrink-0 place-items-center rounded-full px-1", picked > 0 ? "bg-foreground text-[16px] font-extrabold tabular-nums text-background" : "bg-foreground/[0.06] text-foreground")}>
                            {picked > 0 ? `×${picked}` : <ChevronDown className={cn("h-5 w-5 transition-transform", open && "rotate-180")} />}
                        </span>
                    }
                />
            </button>
            {open && (
                <ul className="mt-2 grid grid-cols-2 gap-1.5" data-testid="picker-size-grid">
                    {sizes.map(({ size, quantity }) => {
                        const left = (size.stock_quantity ?? 0) - (size.reserved_quantity ?? 0);
                        const more = () => onQuantity(product, size, quantity + 1);
                        return (
                            <li key={size.id} data-testid="picker-size-cell" className={cn("flex h-[60px] items-center rounded-[18px]", quantity > 0 ? "bg-foreground text-background" : "bg-[var(--card-bg)] text-foreground")}>
                                {quantity > 0 ? (
                                    <>
                                        <button type="button" onClick={() => onQuantity(product, size, quantity - 1)} aria-label={t("manyItems.size.less", { size: size.name })} className="grid h-full w-11 shrink-0 place-items-center"><Minus className="h-5 w-5" aria-hidden="true" /></button>
                                        <span className="min-w-0 flex-1 text-center leading-tight">
                                            <span dir="auto" className="block truncate text-[13px] font-bold opacity-75">{size.name}</span>
                                            <span className="block text-[19px] font-extrabold tabular-nums" data-testid="picker-size-qty">{quantity}</span>
                                        </span>
                                        <button type="button" onClick={more} aria-label={t("manyItems.size.more", { size: size.name })} className="grid h-full w-11 shrink-0 place-items-center"><Plus className="h-5 w-5" aria-hidden="true" /></button>
                                    </>
                                ) : (
                                    <button type="button" onClick={more} aria-label={t("manyItems.size.more", { size: size.name })} className="flex h-full min-w-0 flex-1 items-center gap-2 rounded-[18px] pe-3 ps-3.5 text-start active:bg-foreground/[0.06]">
                                        <span className="min-w-0 flex-1 leading-tight">
                                            <span dir="auto" className="text-page-side block truncate text-[16px] font-bold">{size.name}</span>
                                            <span className={cn("block truncate text-[13px] font-semibold tabular-nums", left > 0 ? STOCK_TONE.ok : STOCK_TONE.out)}>{left > 0 ? t("orders.productPicker.variantLeft", { count: left }) : t("orders.productPicker.variantSoldOut")}</span>
                                        </span>
                                        <Plus className="h-5 w-5 shrink-0" aria-hidden="true" />
                                    </button>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}
        </li>
    );
});
