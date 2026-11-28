"use client";

// =====================================================================
// SingleProductScreen — the home address opens on one product
// =====================================================================
// Edits config.commerce.single_product_id. When it names a visible
// product, the storefront home route renders that product through the
// store's product page sections (no redirect), so an ad that links to the
// bare domain lands on the offer and the order form. Empty = the normal
// home page. A hidden or deleted product falls back to the normal home on
// the storefront, so nothing here can leave the home address blank.
// =====================================================================

import { useCallback } from "react";
import type { UseStoreBuilderV2Return } from "@/hooks/use-store-builder-v2";
import { STRINGS, t as tx, tFormat } from "@/lib/editor-i18n";
import { useEditorLocale } from "@/lib/editor-locale-context";
import { ProductPickerField } from "./resource-picker";
import { ScreenHeader } from "./screen-header";

export interface SingleProductScreenProps {
    builder: UseStoreBuilderV2Return;
    onClose: () => void;
}

export function SingleProductScreen({ builder, onClose }: SingleProductScreenProps): React.ReactElement {
    const locale = useEditorLocale();
    const productId = builder.config.commerce?.single_product_id;

    const setProduct = useCallback(
        (next: string | undefined): void => {
            builder.setConfig(
                (prev) => {
                    const commerce = { ...prev.commerce };
                    if (next) commerce.single_product_id = next;
                    else delete commerce.single_product_id;
                    return { ...prev, commerce };
                },
                tFormat(STRINGS.history.edit_named, locale, {
                    name: tx(STRINGS.page_tree.setting_single_product, locale),
                }),
            );
        },
        [builder, locale],
    );

    return (
        <div data-testid="single-product-screen" className="flex h-full w-full flex-col bg-background">
            <ScreenHeader
                setting="single_product"
                subtitle={tx(STRINGS.single_product.intro, locale)}
                onBack={onClose}
                backTestId="single-product-close"
            />

            <div className="flex flex-1 flex-col gap-4 overflow-y-auto p-5 *:max-w-3xl">
                <div className="rounded-xl border border-(--card-border) bg-(--card-bg) p-3">
                    <ProductPickerField
                        label={tx(STRINGS.single_product.product, locale)}
                        value={productId}
                        onChange={(next) => setProduct(typeof next === "string" && next ? next : undefined)}
                        multiple={false}
                        locale={locale}
                        testId="single-product-product"
                    />
                    <p className="mt-1 text-left! text-xs text-muted-foreground">
                        {tx(STRINGS.single_product.product_hint, locale)}
                    </p>
                </div>

                {productId && (
                    <button
                        type="button"
                        data-testid="single-product-clear"
                        onClick={() => setProduct(undefined)}
                        className="h-11 self-start rounded-lg border border-(--card-border) px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted"
                    >
                        {tx(STRINGS.single_product.clear, locale)}
                    </button>
                )}
            </div>
        </div>
    );
}
