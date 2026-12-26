"use client";

import { FilePen, Store } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { balooArabic, balooDigits } from "@/app/fonts/baloo";
import { PHONE_DISPLAY, PHONE_LOOK } from "@/components/mobile/shell/phone-look";
import { PhoneNote } from "@/components/mobile/shell/phone-note";
import { MORE_ROW, PART } from "@/components/products/editor/part-ids";
import { usePriceState } from "@/components/products/editor/use-price-state";
import { useProductEditorPage, type ProductEditorPageProps, type SaveOutcome } from "@/components/products/editor/use-product-editor-page";
import { useStockState } from "@/components/products/editor/use-stock-state";
import { VoiceMicButton } from "@/components/voice/voice-mic-button";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { EditorInvalidField, EditorRefusal } from "@/hooks/use-product-editor";
import { useBusinessTypes } from "@/hooks/use-tenant";
import { examplePlaceholder } from "@/lib/business-types";
import { cn, formatCount } from "@/lib/utils";
import { ProductDetails, type ProductSheet } from "./product-details";
import { ProductDock } from "./product-dock";
import { ProductHead } from "./product-head";
import { ProductNumbers, ProductNumberSheet, SmallPriceSheet, type ProductNumber } from "./product-numbers";
import { ProductPhotos } from "./product-photos";

/** What a refused save opens, so it never fails on a field the merchant cannot see. The name is typed on the page itself. */
const REFUSED: Record<Exclude<EditorInvalidField, "name">, { number: ProductNumber } | { sheet: ProductSheet }> = {
    price: { number: "price" },
    prices: { sheet: `part:${PART.sizes}` },
    variants: { sheet: `part:${PART.sizes}` },
    bundle: { sheet: "kind" },
    sku: { sheet: `option:${MORE_ROW.codes}` },
    slug: { sheet: `option:${MORE_ROW.link}` },
    tiers: { sheet: `option:${MORE_ROW.tiers}` },
};

/**
 * A product on a phone: its photos and name on ink, its price and stock as two
 * big numbers on white, and everything else a row each. What the computer's
 * page knows and does is the same hook (useProductEditorPage); changing the
 * shop's list of store page parts stays on the computer.
 */
export function PhoneProductPage(props: ProductEditorPageProps) {
    const p = useProductEditorPage(props);
    const { editor, mode, formData, updateField, readOnly, guideFocus, product } = p;
    const { t, language } = useLanguage();
    const dir = useTextDir();
    // A clothing shop sees a shirt as the example, never a perfume.
    const businessTypes = useBusinessTypes();
    const nameBox = useRef<HTMLTextAreaElement>(null);
    const [sheet, setSheet] = useState<ProductSheet | null>(null);
    const [number, setNumber] = useState<ProductNumber | null>(null);
    const [askPrice, setAskPrice] = useState(false);
    const price = usePriceState({ formData, profitAmount: editor.profitAmount, showCost: editor.showCost, showFloor: editor.canSetFloor });
    const stock = useStockState({ formData, updateField, reservedQuantity: product?.reserved_quantity, isNew: mode === "create" });

    const { open: openRow } = p.rows;
    const handled = useRef<EditorRefusal | null>(null);
    useEffect(() => {
        const refusal = editor.refusal;
        if (!refusal || handled.current === refusal) return;
        handled.current = refusal;
        if (refusal.field === "name") {
            nameBox.current?.scrollIntoView({ behavior: "smooth", block: "center" });
            nameBox.current?.focus({ preventScroll: true });
            return;
        }
        const target = REFUSED[refusal.field];
        if ("number" in target) return setNumber(target.number);
        if (target.sheet.startsWith("option:")) openRow(target.sheet.slice("option:".length));
        setSheet(target.sheet);
    }, [editor.refusal, openRow]);

    const follow = (outcome: SaveOutcome) => {
        if (outcome === "price") setAskPrice(true);
        if (outcome !== "next") return;
        window.scrollTo({ top: 0, behavior: "smooth" });
        nameBox.current?.focus({ preventScroll: true });
    };
    const nameError = formData.name.trim() ? null : p.refusedWith("name");

    return (
        <div dir={dir} data-testid="phone-product" className={cn(balooArabic.variable, balooDigits.variable, "flex min-h-dvh flex-col")} style={{ background: PHONE_LOOK.ink }}>
            <ProductHead p={p} />
            <div className="pb-5 pt-1 text-white">
                <ProductPhotos p={p} onSaved={follow} />
                {/* The mic's room is the row's, not the box's: an empty box counts as left to right and would leave it on the wrong side. */}
                <div className={cn("relative mt-4 ps-5", readOnly ? "pe-5" : "pe-16")} data-guide="product-name">
                    <label htmlFor="product-name" className="sr-only">{t("products.ed.name")}</label>
                    <textarea
                        ref={nameBox}
                        id="product-name"
                        aria-required
                        aria-invalid={!!nameError || undefined}
                        aria-describedby={nameError ? "product-name-error" : undefined}
                        rows={1}
                        dir="auto"
                        readOnly={readOnly}
                        enterKeyHint="done"
                        value={formData.name}
                        // The name is one line: Enter closes the keyboard and pasted line breaks become spaces.
                        onKeyDown={(event) => {
                            if (event.key !== "Enter") return;
                            event.preventDefault();
                            event.currentTarget.blur();
                        }}
                        onChange={(event) => updateField("name", event.target.value.replace(/\s*\n\s*/g, " "))}
                        placeholder={mode === "create" ? examplePlaceholder(businessTypes, "product_i18n", language, t("products.ed.namePh")) : t("products.ed.name")}
                        className={cn(PHONE_DISPLAY, "text-page-side block w-full resize-none bg-transparent p-0 font-bold leading-[1.3] text-white shadow-none! outline-none! ring-0! field-sizing-content placeholder:text-white/40", formData.name.length > 40 ? "text-[22px]" : "text-[28px]")}
                    />
                    {!readOnly && <VoiceMicButton value={formData.name} onValueChange={(next) => updateField("name", next)} className="end-3 top-0 h-11 w-11 text-white/75" />}
                    {nameError && <p id="product-name-error" role="alert" className="mt-1 text-[15px] font-bold text-[#ffd29a]">{nameError}</p>}
                </div>
            </div>

            <div className="flex-1 space-y-6 rounded-t-[28px] bg-[var(--card-bg)] px-4 pt-4 text-foreground" style={{ paddingBottom: "calc(170px + env(safe-area-inset-bottom))" }}>
                <div className="space-y-2.5">
                    {editor.hasDraft && !readOnly && (
                        <div data-testid="phone-product-draft">
                            <PhoneNote icon={FilePen} tone="info" title={t("products.ed.draftFound")} />
                            <div className="mt-2 flex gap-2">
                                <button type="button" onClick={editor.dismissDraft} className="min-h-12 flex-1 rounded-full bg-foreground/[0.06] text-[16px] font-bold">{t("products.ed.dismiss")}</button>
                                <button type="button" onClick={editor.handleRestoreDraft} className="min-h-12 flex-1 rounded-full bg-foreground text-[16px] font-bold text-background">{t("products.ed.restoreDraft")}</button>
                            </div>
                        </div>
                    )}
                    <ProductNumbers p={p} price={price} stock={stock} onOpen={setNumber} onSizes={() => setSheet(`part:${PART.sizes}`)} />
                    {!!formData.website_price && formData.website_price !== formData.price && (
                        <PhoneNote icon={Store} title={t("productEditor.price.website", { price: formatCount(formData.website_price) })} action={{ label: t("productEditor.edit"), onClick: () => { openRow(MORE_ROW.storePrice); setSheet(`option:${MORE_ROW.storePrice}`); } }} />
                    )}
                </div>
                {!guideFocus && <ProductDetails p={p} price={price} stock={stock} sheet={sheet} onSheet={setSheet} onNumber={setNumber} />}
            </div>

            {!readOnly && <ProductDock p={p} onSave={(next) => void p.saveAll(next).then(follow)} />}
            <ProductNumberSheet p={p} price={price} stock={stock} open={number} onClose={() => setNumber(null)} onSmallPrice={() => setAskPrice(true)} />
            <SmallPriceSheet p={p} open={askPrice} onClose={() => setAskPrice(false)} />
        </div>
    );
}
