"use client";

import { Check, Plus, Ruler } from "lucide-react";
import { VoiceMicButton } from "@/components/voice/voice-mic-button";
import { COMPUTER_FIELDS } from "@/components/mobile/shell/computer-fields";
import { PhoneActionRow, PhoneActionSheet } from "@/components/mobile/shell/phone-action-sheet";
import { PHONE_INPUT, PhoneField } from "@/components/mobile/shell/phone-field";
import { BundleBuilderSection } from "@/components/products/editor/bundle-builder-section";
import { DigitalFieldsSection } from "@/components/products/editor/digital-fields-section";
import { PART } from "@/components/products/editor/part-ids";
import { SellUnitFields } from "@/components/products/editor/sell-unit-fields";
import { ServiceFieldsSection } from "@/components/products/editor/service-fields-section";
import { StorePartFields } from "@/components/products/editor/store-part-fields";
import { OPTION_GROUPS, useMoreOptions } from "@/components/products/editor/use-more-options";
import type { usePriceState } from "@/components/products/editor/use-price-state";
import type { ProductEditorPageModel } from "@/components/products/editor/use-product-editor-page";
import type { useStockState } from "@/components/products/editor/use-stock-state";
import { useStoreParts } from "@/components/products/editor/use-store-parts";
import { PartIcon } from "@/components/products/page-parts/part-meta";
import { PhoneSheet } from "@/components/mobile/shell/phone-sheet";
import { useCategoriesQuery } from "@/hooks/use-categories-query";
import { useLanguage } from "@/hooks/use-language";
import { cn, formatCount } from "@/lib/utils";
import { EditSheet } from "./edit-sheet";
import { ProductCategorySheet } from "./product-category";
import type { ProductNumber } from "./product-numbers";
import { ProductGroup, ProductRow } from "./product-row";
import { ProductSizes } from "./product-sizes";
import { useLast } from "./use-last";

/** A sheet of the page: one of these, a store page part, or one of the rare options. */
export type ProductSheet = "category" | "unit" | "shows" | "kind" | "options" | `part:${string}` | `option:${string}`;

/** The longest a short line may be. */
const SHORT_MAX = 200;

interface ProductDetailsProps {
    p: ProductEditorPageModel;
    price: ReturnType<typeof usePriceState>;
    stock: ReturnType<typeof useStockState>;
    sheet: ProductSheet | null;
    onSheet: (sheet: ProductSheet | null) => void;
    onNumber: (number: ProductNumber) => void;
}

/** Everything about the product past its photo, name and two numbers: a row each, saying what it holds, with its fields a tap away. */
export function ProductDetails({ p, price, stock, sheet, onSheet, onNumber }: ProductDetailsProps) {
    const { t } = useLanguage();
    const { editor, mode, formData, updateField, readOnly, productId, specs, changed, anyChanged, asksSize, rows, recipeUses, hasStock, sellUnit } = p;
    const { data: categories = [] } = useCategoriesQuery();
    const store = useStoreParts({ editor, specs: specs.changes, changed, asksSize });
    const options = useMoreOptions({ editor, mode, productId, recipeUses, rows, readOnly, asksSize });
    const none = t("products.ed.more.none");
    const sellable = !formData.is_supply;
    const amount = (number: number) => ({ value: number > 0 ? formatCount(number) : none, empty: number <= 0 });
    const category = categories.find((row) => row.id === formData.category_id);
    const close = () => onSheet(null);

    const shown = useLast(sheet);
    const part = store.parts.find(({ id }) => shown === `part:${id}`);
    const option = [...options.shown, ...options.hidden].find(({ id }) => shown === `option:${id}`);
    const openOption = (id: string) => {
        // Seen from now on: the option stays among the ones the product uses.
        rows.open(id);
        onSheet(`option:${id}`);
    };

    return (
        <>
            {sellable && (
                <ProductGroup>
                    <ProductRow label={t("productEditor.category")} value={category ? <bdi>{category.name}</bdi> : t("products.category.uncategorized")} empty={!category} edited={changed.has("category_id")} disabled={readOnly} onClick={() => onSheet("category")} data-testid="phone-product-category-row" />
                    <PhoneField htmlFor="product-short-description" label={t("productEditor.short")} aside={t("productEditor.shortHint")} className="rounded-none!">
                        <div className={cn(!readOnly && "pe-10")}>
                            <textarea
                                id="product-short-description"
                                dir="auto"
                                rows={2}
                                maxLength={SHORT_MAX}
                                readOnly={readOnly}
                                value={formData.short_description}
                                onChange={(event) => updateField("short_description", event.target.value)}
                                placeholder={t("productEditor.shortPh")}
                                className={cn(PHONE_INPUT, "text-page-side text-[16px] font-medium field-sizing-content")}
                            />
                        </div>
                        {!readOnly && <VoiceMicButton value={formData.short_description} onValueChange={(next) => updateField("short_description", next)} maxLength={SHORT_MAX} className="end-0 top-0 h-11 w-11" />}
                    </PhoneField>
                </ProductGroup>
            )}

            {sellable && (
                <ProductGroup title={t("productEditor.price.title")}>
                    <ProductRow label={t("products.ed.compareAt")} {...amount(price.before)} edited={changed.has("compare_at_price")} disabled={readOnly} onClick={() => onNumber("compare")} />
                    {editor.showCost && <ProductRow label={t("products.ed.cost")} {...amount(price.cost)} edited={changed.has("cost")} disabled={readOnly} onClick={() => onNumber("cost")} />}
                    {editor.canSetFloor && <ProductRow label={t("floor.label")} {...amount(price.floor)} edited={changed.has("floor_price")} disabled={readOnly} onClick={() => onNumber("floor")} />}
                    {sellUnit && <ProductRow label={t("sellUnit.soldBy")} value={t(formData.sell_unit ? `sellUnit.${formData.sell_unit}` : "sellUnit.piece")} edited={anyChanged("sell_unit", "unit_step", "track_serials", "check_by")} onClick={() => onSheet("unit")} />}
                </ProductGroup>
            )}

            {hasStock && (
                <ProductGroup title={t("productEditor.stock.title")}>
                    <ProductRow label={t("productEditor.stock.store")} value={stock.shows === "own" ? stock.amt(formData.storefront_stock ?? 0) : stock.choices.find(({ id }) => id === stock.shows)?.label} edited={anyChanged("storefront_stock", "storefront_sold_out")} disabled={readOnly} onClick={() => onSheet("shows")} />
                    <ProductRow label={t("productEditor.stock.alertLabel")} value={stock.amt(formData.low_stock_threshold)} edited={changed.has("low_stock_threshold")} disabled={readOnly} onClick={() => onNumber("alert")} />
                </ProductGroup>
            )}

            {(sellable || store.parts.length > 0) && (
                <ProductGroup title={sellable ? t("productEditor.parts.title") : undefined}>
                    {formData.product_type !== "physical" && <ProductRow label={t(`products.ed.type.${formData.product_type}`)} onClick={() => onSheet("kind")} />}
                    {store.parts.map((entry) => (
                        <ProductRow
                            key={entry.id}
                            icon={entry.part ? <PartIcon kind={entry.part.kind} className="h-9 w-9" /> : <span className="grid h-9 w-9 place-items-center rounded-lg bg-teal-50 text-teal-700 dark:bg-teal-400/15 dark:text-teal-300"><Ruler className="h-5 w-5" /></span>}
                            label={entry.title}
                            says={entry.says ? <bdi>{entry.says}</bdi> : entry.chips?.length ? entry.chips.join(" · ") : entry.quiet}
                            edited={entry.edited}
                            onClick={() => onSheet(`part:${entry.id}`)}
                            data-testid={`phone-${entry.id}`}
                        />
                    ))}
                </ProductGroup>
            )}

            <ProductGroup title={t("productEditor.more.title")}>
                {options.shown.map((row) => <ProductRow key={row.id} label={row.label} value={row.value} onClick={() => openOption(row.id)} />)}
                {options.hidden.length > 0 && (
                    <button type="button" onClick={() => onSheet("options")} data-testid="phone-product-options" className="flex min-h-[60px] w-full items-center gap-3 px-4 text-start text-[16px] font-bold text-foreground active:bg-foreground/[0.05]">
                        <Plus className="h-5 w-5 shrink-0" aria-hidden="true" />{t("productEditor.more.add")}
                    </button>
                )}
            </ProductGroup>

            <ProductCategorySheet open={sheet === "category"} onClose={close} value={formData.category_id ?? null} onChange={(id) => updateField("category_id", id)} />
            {sellUnit && (
                <EditSheet open={sheet === "unit"} onClose={close} title={t("sellUnit.soldBy")} readOnly={readOnly} className={COMPUTER_FIELDS}>
                    <SellUnitFields formData={formData} updateField={updateField} lockedReason={sellUnit.lockedReason} stickersFor={sellUnit.stickersFor} />
                </EditSheet>
            )}
            <PhoneActionSheet open={sheet === "shows"} onClose={close} title={t("productEditor.stock.store")} data-testid="phone-product-shows">
                {stock.choices.map(({ id, label }) => (
                    <PhoneActionRow
                        key={id}
                        label={label}
                        selected={stock.shows === id}
                        trailing={stock.shows === id && <Check className="me-2 h-5 w-5" aria-hidden="true" />}
                        onClick={() => {
                            stock.choose(id);
                            // The shop's own number is typed next; the other two need nothing more.
                            if (id !== "own") return;
                            close();
                            onNumber("own");
                        }}
                    />
                ))}
                <p role="status" className="px-2.5 pt-3 text-[15px] leading-relaxed text-[var(--foreground-muted)]">{stock.hint}</p>
            </PhoneActionSheet>
            <EditSheet open={sheet === "kind"} onClose={close} title={t(`products.ed.type.${formData.product_type}`)} readOnly={readOnly} className={COMPUTER_FIELDS}>
                {formData.product_type === "digital" && <DigitalFieldsSection formData={formData} updateField={updateField} />}
                {formData.product_type === "service" && <ServiceFieldsSection formData={formData} updateField={updateField} />}
                {formData.product_type === "bundle" && <BundleBuilderSection formData={formData} updateField={updateField} currentProductId={productId} />}
            </EditSheet>
            <EditSheet open={!!part && sheet === shown} onClose={close} title={part?.title ?? ""} readOnly={readOnly} data-testid="phone-product-part">
                {part && (part.id === PART.sizes ? <ProductSizes p={p} /> : (
                    <div className={COMPUTER_FIELDS}>
                        <span id="phone-part-title" className="sr-only">{part.title}</span>
                        <StorePartFields
                            entry={part}
                            editor={editor}
                            productId={productId}
                            specs={specs.changes}
                            setPartValue={store.setPartValue}
                            readOnly={readOnly}
                            titleId="phone-part-title"
                            onPerSize={store.options.some((one) => one.option_type === "size") ? () => onSheet(`part:${PART.sizes}`) : undefined}
                        />
                    </div>
                ))}
            </EditSheet>
            <EditSheet open={!!option && sheet === shown} onClose={close} title={option?.label ?? ""} readOnly={readOnly} className={cn(COMPUTER_FIELDS, "space-y-4")} data-testid="phone-product-option">
                {option?.body}
            </EditSheet>
            <PhoneSheet open={sheet === "options"} onClose={close} title={t("productEditor.more.add")} data-testid="phone-product-options-sheet">
                {OPTION_GROUPS.map((group) => {
                    const list = options.hidden.filter((row) => row.group === group);
                    return list.length > 0 && (
                        <section key={group} className="pb-4">
                            <h3 className="px-1 pb-2 text-[14px] font-bold text-[var(--foreground-muted)]">{t(`products.ed.more.group.${group}`)}</h3>
                            <div className="flex flex-wrap gap-2">
                                {list.map((row) => <button key={row.id} type="button" onClick={() => openOption(row.id)} className="min-h-12 rounded-full bg-foreground/[0.06] px-4 text-start text-[16px] font-bold text-foreground active:scale-[0.97]">{row.label}</button>)}
                            </div>
                        </section>
                    );
                })}
            </PhoneSheet>
        </>
    );
}
