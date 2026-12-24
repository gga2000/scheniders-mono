"use client";

import { Camera, ChevronLeft, ChevronRight, EyeOff, Package, Plus, Search, SlidersHorizontal, X } from "lucide-react";
import { useMemo, useState } from "react";
import { balooArabic } from "@/app/fonts/baloo";
import { QuietLink } from "@/components/layout/quiet-link";
import { PHONE_DISPLAY, PHONE_LOOK } from "@/components/mobile/shell/phone-look";
import { ProductThumb } from "@/components/products/product-thumb";
import { StockQuickAdjust } from "@/components/products/stock-quick-adjust";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { usePermission } from "@/hooks/use-permission";
import { useProductsCrud } from "@/hooks/use-products-crud";
import { PERMISSIONS } from "@/lib/permissions";
import { formatStockCount, getAvailableStock, getStockStatus, type Product } from "@/lib/supabase";
import { cn, formatIQD } from "@/lib/utils";
import { PageSkeleton } from "@scheniders/ui/skeletons";

type StockFilter = "all" | "low_stock" | "out_of_stock";

const STOCK_TONE: Record<ReturnType<typeof getStockStatus>, string> = {
    in_stock: "bg-emerald-100 text-emerald-800",
    low_stock: "bg-amber-100 text-amber-800",
    out_of_stock: "bg-red-100 text-red-700",
};

/**
 * The phone app's Products tab: one list to check a price or fix a count while
 * standing at the shelf. Photo, name, price and stock on each row; a tap on
 * the stock opens the same count window the computer uses. Categories, bulk
 * edits, exports and the other tabs stay on the full page (`onFullTools`).
 */
export function PhoneProductsPage({ onFullTools }: { onFullTools: () => void }) {
    const { t, language } = useLanguage();
    const dir = useTextDir();
    const { products, loading, error } = useProductsCrud();
    const { can } = usePermission();
    const canEdit = can(PERMISSIONS.EDIT_PRODUCTS);
    const [query, setQuery] = useState("");
    const [filter, setFilter] = useState<StockFilter>("all");
    const [adjusting, setAdjusting] = useState<Product | null>(null);
    const Chevron = language === "ar" ? ChevronLeft : ChevronRight;

    const live = useMemo(() => products.filter((product) => !product.is_archived), [products]);
    const counts = useMemo(
        () => ({
            all: live.length,
            low_stock: live.filter((product) => getStockStatus(product) === "low_stock").length,
            out_of_stock: live.filter((product) => getStockStatus(product) === "out_of_stock").length,
        }),
        [live],
    );
    const shown = useMemo(() => {
        const needle = query.trim().toLowerCase();
        return live.filter(
            (product) =>
                (filter === "all" || getStockStatus(product) === filter) &&
                (!needle || product.name.toLowerCase().includes(needle) || (product.sku ?? "").toLowerCase().includes(needle)),
        );
    }, [live, query, filter]);

    if (loading && products.length === 0) return <PageSkeleton />;

    const chips: { id: StockFilter; labelKey: string }[] = [
        { id: "all", labelKey: "phone.products.all" },
        { id: "low_stock", labelKey: "phone.products.low" },
        { id: "out_of_stock", labelKey: "phone.products.out" },
    ];

    return (
        <div data-testid="phone-products" dir={dir} className={cn(balooArabic.variable, "space-y-3 px-4 pb-6 pt-1")}>
            <div className="flex items-center gap-2">
                <h1 className={cn(PHONE_DISPLAY, "text-[30px] font-bold leading-tight text-foreground")}>{t("products.title")}</h1>
                <span className="grid h-8 min-w-8 place-items-center rounded-full bg-foreground px-2.5 text-[14px] font-extrabold text-background tabular-nums">{counts.all}</span>
                <span className="flex-1" />
                <button
                    type="button"
                    onClick={onFullTools}
                    aria-label={t("phone.products.fullTools")}
                    className="grid h-11 w-11 place-items-center rounded-full bg-[var(--card-bg)] text-foreground active:scale-95"
                >
                    <SlidersHorizontal className="h-5 w-5" />
                </button>
                {canEdit && (
                    <QuietLink
                        href="/products/new"
                        aria-label={t("products.addProduct")}
                        className="grid h-11 w-11 place-items-center rounded-full text-white active:scale-95"
                        style={{ background: PHONE_LOOK.ink }}
                    >
                        <Plus className="h-5 w-5" strokeWidth={2.4} />
                    </QuietLink>
                )}
            </div>

            {canEdit && (
                <QuietLink
                    href="/products/photos"
                    className="flex min-h-[64px] items-center gap-3 rounded-[24px] px-5 text-white active:scale-[0.99]"
                    style={{ background: PHONE_LOOK.red }}
                >
                    <Camera className="h-6 w-6 shrink-0" />
                    <span className={cn(PHONE_DISPLAY, "flex-1 text-[19px] font-bold")}>{t("phone.products.photos")}</span>
                    <Chevron className="h-5 w-5 opacity-80" />
                </QuietLink>
            )}

            <label className="flex h-12 items-center gap-2.5 rounded-full bg-[var(--card-bg)] px-4 text-muted-foreground">
                <Search className="h-5 w-5 shrink-0" />
                <input
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder={t("products.searchPlaceholder")}
                    enterKeyHint="search"
                    className="min-w-0 flex-1 bg-transparent text-[16px] font-medium text-foreground outline-none placeholder:text-muted-foreground"
                />
                {query && (
                    <button type="button" onClick={() => setQuery("")} aria-label={t("phone.products.clearSearch")} className="-me-2 grid h-10 w-10 place-items-center rounded-full">
                        <X className="h-5 w-5" />
                    </button>
                )}
            </label>

            <div className="flex gap-2">
                {chips.map((chip) => (
                    <button
                        key={chip.id}
                        type="button"
                        onClick={() => setFilter(chip.id)}
                        aria-pressed={filter === chip.id}
                        className={cn(
                            "flex h-11 items-center gap-2 rounded-full px-4 text-[15px] font-bold active:scale-95",
                            filter === chip.id ? "bg-foreground text-background" : "bg-[var(--card-bg)] text-foreground",
                        )}
                    >
                        {t(chip.labelKey)}
                        <span className="tabular-nums opacity-70">{counts[chip.id]}</span>
                    </button>
                ))}
            </div>

            {error && shown.length === 0 ? (
                <p role="alert" className="rounded-[24px] bg-[var(--card-bg)] p-5 text-center text-[15px] font-medium text-foreground">{t("phone.products.loadFailed")}</p>
            ) : shown.length === 0 ? (
                <div className="grid place-items-center gap-2 rounded-[24px] bg-[var(--card-bg)] px-5 py-10 text-center">
                    <Package className="h-8 w-8 text-muted-foreground" />
                    <p className="text-[17px] font-bold text-foreground">{t("products.emptyState.title")}</p>
                    {(query || filter !== "all") && <p className="text-[14px] text-muted-foreground">{t("products.emptyState.descFilter")}</p>}
                </div>
            ) : (
                <ul className="overflow-hidden rounded-[24px] bg-[var(--card-bg)]">
                    {shown.map((product, index) => {
                        const status = getStockStatus(product);
                        const available = getAvailableStock(product);
                        return (
                            <li key={product.id} className={cn("flex items-center gap-3 px-3 py-2.5", index > 0 && "border-t border-[var(--card-border)]/60")}>
                                <QuietLink href={`/products/${product.id}`} className="flex min-w-0 flex-1 items-center gap-3 active:opacity-70">
                                    <span className="relative grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-2xl bg-foreground/[0.06] text-muted-foreground">
                                        {product.image_url ? <ProductThumb src={product.image_url} alt="" sizes="64px" priority={index < 6} /> : <Package className="h-6 w-6" />}
                                    </span>
                                    <span className="min-w-0 flex-1">
                                        <span className="line-clamp-2 text-[16px] font-bold leading-snug text-foreground">{product.name}</span>
                                        <span className="mt-0.5 flex items-center gap-2 text-[15px] font-semibold text-muted-foreground">
                                            <bdi className="tabular-nums">{formatIQD(product.price)}</bdi>
                                            {!product.is_visible && <EyeOff className="h-4 w-4" aria-label={t("products.hiddenInStore")} />}
                                        </span>
                                    </span>
                                </QuietLink>
                                <button
                                    type="button"
                                    disabled={!canEdit || Boolean(product.sell_unit)}
                                    onClick={() => setAdjusting(product)}
                                    aria-label={t("phone.products.stockOf", { name: product.name, count: formatStockCount(available) })}
                                    className={cn("grid h-12 min-w-[64px] shrink-0 place-items-center rounded-2xl px-3 active:scale-95", STOCK_TONE[status])}
                                >
                                    <bdi className="text-[20px] font-extrabold leading-none tabular-nums">{formatStockCount(available)}</bdi>
                                    <span className="text-[11px] font-bold leading-none">{t(status === "out_of_stock" ? "phone.products.out" : status === "low_stock" ? "phone.products.low" : "phone.products.inStock")}</span>
                                </button>
                            </li>
                        );
                    })}
                </ul>
            )}

            {adjusting && (
                <div className="fixed inset-0 z-[60] flex items-end bg-black/45" onClick={() => setAdjusting(null)}>
                    <div
                        role="dialog"
                        aria-modal="true"
                        aria-label={adjusting.name}
                        className="w-full rounded-t-[28px] bg-[var(--card-bg)] p-4 pb-[max(1rem,var(--safe-area-bottom))]"
                        onClick={(event) => event.stopPropagation()}
                    >
                        <StockQuickAdjust
                            productId={adjusting.id}
                            productName={adjusting.name}
                            currentStock={adjusting.stock_quantity}
                            reserved={adjusting.reserved_quantity || 0}
                            onClose={() => setAdjusting(null)}
                        />
                    </div>
                </div>
            )}
        </div>
    );
}
