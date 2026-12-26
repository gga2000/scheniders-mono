"use client";

import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import { COMPUTER_FIELDS } from "@/components/mobile/shell/computer-fields";
import { PhoneActionSheet } from "@/components/mobile/shell/phone-action-sheet";
import { BIG_DIGITS } from "@/components/mobile/shell/phone-look";
import { PhoneNumberSheet } from "@/components/mobile/shell/phone-number-sheet";
import { BareChapters } from "@/components/products/editor/editor-chapter";
import type { ProductEditorPageModel } from "@/components/products/editor/use-product-editor-page";
import { VariantOptionsBuilder } from "@/components/products/editor/variant-options-builder";
import { useLanguage } from "@/hooks/use-language";
import { cn, formatCount } from "@/lib/utils";
import { useLast } from "./use-last";

/** The number being typed: a size's place in the list, or every size at once. */
interface Typing { at: number | "all"; field: "price" | "stock_quantity" }

const NUMBER = "flex min-h-[56px] min-w-0 flex-1 flex-col justify-center rounded-[18px] bg-[var(--card-bg)] px-3.5 text-start active:scale-[0.98] disabled:active:scale-100";
const NAME = "text-[13px] font-bold leading-tight text-[var(--foreground-muted)]";

/**
 * The product's sizes and colours: what they are, then each one with its price
 * and its count. The computer's table holds the rest (cost, SKU, a photo of
 * each).
 */
export function ProductSizes({ p }: { p: ProductEditorPageModel }) {
    const { t } = useLanguage();
    const { editor, formData, readOnly } = p;
    const { variants } = formData;
    const [typing, setTyping] = useState<Typing | null>(null);
    const shown = useLast(typing);
    const diff = useLast(editor.pendingVariantDiff);
    const title = (field: Typing["field"]) => t(field === "price" ? "products.vm.price" : "products.vm.stock");
    const one = shown && shown.at !== "all" ? variants[shown.at] : undefined;
    const lost = diff?.removed.some((size) => size.stock_quantity > 0) ?? false;

    return (
        <>
            <div className={COMPUTER_FIELDS}>
                <BareChapters><VariantOptionsBuilder options={formData.variant_options} onChange={editor.updateVariantOptions} disabled={readOnly} /></BareChapters>
            </div>

            {variants.length > 1 && !readOnly && (
                <div className="mt-4 flex gap-2">
                    {(["price", "stock_quantity"] as const).map((field) => (
                        <button key={field} type="button" onClick={() => setTyping({ at: "all", field })} className="min-h-12 flex-1 rounded-full bg-foreground/[0.06] px-3 text-[15px] font-bold text-foreground active:scale-[0.98]">
                            {t(field === "price" ? "phone.product.onePrice" : "phone.product.oneStock")}
                        </button>
                    ))}
                </div>
            )}
            <ul className="mt-3 space-y-2.5" data-testid="phone-product-sizes">
                {variants.map((size, at) => {
                    const on = size.is_enabled !== false;
                    return (
                        <li key={size.id ?? size.name} className={cn("rounded-[24px] bg-foreground/[0.045] p-2.5", !on && "opacity-60")}>
                            <div className="flex min-h-11 items-center gap-2 ps-1.5">
                                <span className="min-w-0 flex-1 text-[17px] font-bold leading-snug text-foreground"><bdi>{size.name}</bdi></span>
                                <button
                                    type="button"
                                    disabled={readOnly}
                                    aria-pressed={on}
                                    onClick={() => editor.updateVariantRow(at, { is_enabled: !on })}
                                    className={cn("flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[14px] font-bold [&_svg]:h-4 [&_svg]:w-4", on ? "text-emerald-700 dark:text-emerald-300" : "bg-[var(--card-bg)] text-foreground")}
                                >
                                    {on ? <Eye aria-hidden="true" /> : <EyeOff aria-hidden="true" />}{t(on ? "phone.product.sizeOn" : "phone.product.sizeOff")}
                                </button>
                            </div>
                            <div className="mt-1.5 flex gap-2">
                                {(["price", "stock_quantity"] as const).map((field) => (
                                    <button key={field} type="button" disabled={readOnly} onClick={() => setTyping({ at, field })} className={cn(NUMBER, field === "stock_quantity" && "max-w-[38%]")}>
                                        <span className={NAME}>{title(field)}</span>
                                        <span className={cn(BIG_DIGITS, "truncate text-[22px] font-bold leading-tight text-foreground")}>{formatCount(size[field] || 0)}</span>
                                    </button>
                                ))}
                            </div>
                        </li>
                    );
                })}
            </ul>

            {shown && (
                <PhoneNumberSheet
                    open={typing !== null}
                    onClose={() => setTyping(null)}
                    title={`${title(shown.field)} · ${one ? one.name : t("phone.product.allSizes")}`}
                    value={one ? one[shown.field] || 0 : shown.field === "price" ? formData.price : 0}
                    unit={shown.field === "price" ? undefined : t("productEditor.stock.pieces")}
                    digits={shown.field === "price" ? undefined : 6}
                    thousands={shown.field === "price"}
                    onDone={(typed) => (shown.at === "all" ? editor.applyToAllVariants(shown.field, typed) : editor.updateVariantRow(shown.at, { [shown.field]: typed }))}
                />
            )}

            {/* Taking a value out takes its sizes with it: said before it happens. */}
            {diff && (
                <PhoneActionSheet open={editor.pendingVariantDiff !== null} onClose={editor.cancelVariantChanges} title={t("products.variants.willBeRemoved", { count: diff.removed.length })} data-testid="phone-sizes-change">
                    <ul className="flex flex-wrap gap-2 px-1 pb-4">
                        {diff.removed.map((size) => (
                            <li key={size.name} className="rounded-full bg-red-50 px-4 py-2 text-[15px] font-bold text-red-700 dark:bg-red-500/15 dark:text-red-300"><bdi>{size.name}</bdi>{size.stock_quantity > 0 && ` · ${formatCount(size.stock_quantity)}`}</li>
                        ))}
                    </ul>
                    {lost && <p className="px-1 pb-4 text-[15px] font-medium leading-relaxed text-foreground">{t("products.variants.stockWarning")}</p>}
                    <div className="flex gap-2">
                        <button type="button" onClick={editor.cancelVariantChanges} className="min-h-[58px] flex-1 rounded-[22px] bg-foreground/[0.06] text-[17px] font-bold text-foreground">{t("phone.product.keepSizes")}</button>
                        <button type="button" onClick={editor.confirmVariantChanges} className="min-h-[58px] flex-1 rounded-[22px] bg-red-600 text-[17px] font-extrabold text-white">{t("phone.product.dropSizes")}</button>
                    </div>
                </PhoneActionSheet>
            )}
        </>
    );
}
