"use client";

import { ChevronDown, ChevronUp, EyeOff, Layers, Package } from "lucide-react";
import { useWindowVirtualizer } from "@tanstack/react-virtual";
import { useState } from "react";
import { QuietLink } from "@/components/layout/quiet-link";
import { ProductThumb } from "@/components/products/product-thumb";
import { useLanguage } from "@/hooks/use-language";
import { SHELF_PHOTO, shelfRow, stockFixedHere } from "@/lib/products/phone-shelf";
import { cn } from "@/lib/utils";
import type { Product } from "@/types/product";
import { SHELF, ShelfRowBody } from "./shelf-parts";

/** A row with a one-line name; each row is measured once it is drawn. */
const ROW_HEIGHT_PX = 84;
/** The rows on the first screen, whose photos are asked for at once. */
const FIRST_SCREEN = 6;

interface ShelfListProps {
    products: Product[];
    /** The shop's extra products, behind a row that opens them. */
    extra: Product[];
    /** Opens the count of a product; absent for someone who may not change it. */
    onFixStock?: (product: Product) => void;
}

/** The phone's products, one under the other in one field. */
export function ShelfList({ products, extra, onFixStock }: ShelfListProps) {
    const [extraOpen, setExtraOpen] = useState(false);
    const rows: (Product | "extra")[] = extra.length === 0 ? products : [...products, "extra", ...(extraOpen ? extra : [])];
    const virtualizer = useWindowVirtualizer({
        count: rows.length,
        estimateSize: () => ROW_HEIGHT_PX,
        getItemKey: (index) => {
            const row = rows[index];
            return row === "extra" ? row : row.id;
        },
        // The list starts under the page's top, which these rows make up for.
        overscan: 8,
    });

    return (
        <ul className={cn(SHELF.list, "relative")} style={{ height: virtualizer.getTotalSize() }}>
            {virtualizer.getVirtualItems().map(({ key, index, start }) => {
                const row = rows[index];
                return (
                    <li
                        key={key}
                        data-index={index}
                        ref={virtualizer.measureElement}
                        className={cn("absolute left-0 top-0 w-full", index > 0 && SHELF.line)}
                        style={{ transform: `translateY(${start}px)` }}
                    >
                        {row === "extra"
                            ? <ExtraRow count={extra.length} open={extraOpen} onToggle={() => setExtraOpen((open) => !open)} />
                            : <ShelfRow product={row} onFixStock={onFixStock} priority={index < FIRST_SCREEN} />}
                    </li>
                );
            })}
        </ul>
    );
}

/** The product's photo; a box while it has none, or when its photo is gone. */
function ShelfPhoto({ src, priority }: { src: string | null | undefined; priority: boolean }) {
    const [gone, setGone] = useState<string | null>(null);
    if (!src || src === gone) return <Package className="h-6 w-6" aria-hidden="true" />;
    return <ProductThumb src={src} alt="" sizes={SHELF_PHOTO.sizes} priority={priority} onError={() => setGone(src)} />;
}

function ShelfRow({ product, onFixStock, priority }: { product: Product; onFixStock?: (product: Product) => void; priority: boolean }) {
    const { t, language } = useLanguage();
    const { price, stock, stockLabel, stockColour } = shelfRow(product, t, language === "ar" ? "ar" : "en");
    const href = `/products/${product.id}/edit`;
    const body = (
        <ShelfRowBody
            photo={<ShelfPhoto src={product.image_url} priority={priority} />}
            name={<span dir="auto" className={SHELF.name}>{product.name}</span>}
            price={<bdi className={SHELF.price}>{price}</bdi>}
            hidden={!product.is_visible && <EyeOff className="h-4 w-4" aria-label={t("products.hiddenInStore")} />}
        />
    );
    const tile = (
        <>
            <bdi className={SHELF.count}>{stock}</bdi>
            <span className={SHELF.stockLabel}>{stockLabel}</span>
        </>
    );
    // A count that is not fixed here opens the product with the rest of the row.
    if (!onFixStock || !stockFixedHere(product)) {
        return (
            <QuietLink href={href} className={cn(SHELF.row, "active:opacity-70")}>
                {body}
                <span className={cn(SHELF.stock, stockColour)}>{tile}</span>
            </QuietLink>
        );
    }
    return (
        <div className={SHELF.row}>
            <QuietLink href={href} className={SHELF.opens}>{body}</QuietLink>
            <button
                type="button"
                onClick={() => onFixStock(product)}
                aria-label={t("phone.products.stockOf", { name: product.name, count: stock })}
                className={cn(SHELF.stock, "active:scale-95", stockColour)}
            >
                {tile}
            </button>
        </div>
    );
}

function ExtraRow({ count, open, onToggle }: { count: number; open: boolean; onToggle: () => void }) {
    const { t } = useLanguage();
    const Arrow = open ? ChevronUp : ChevronDown;
    return (
        <button type="button" aria-expanded={open} onClick={onToggle} className="flex min-h-16 w-full items-center gap-3 px-4 text-start active:bg-foreground/[0.04]">
            <Layers className="h-5 w-5 shrink-0 text-(--foreground-muted)" aria-hidden="true" />
            <span className="min-w-0 flex-1 text-[16px] font-bold text-foreground">
                {t("products.filler.group")} <bdi className="tabular-nums text-(--foreground-muted)">{count}</bdi>
            </span>
            <Arrow className="h-5 w-5 shrink-0 text-(--foreground-muted)" aria-hidden="true" />
        </button>
    );
}
