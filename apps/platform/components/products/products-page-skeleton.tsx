"use client";

import { ChevronRight, Layers, Package, ShoppingCart, type LucideIcon } from "lucide-react";
import { FirstLine } from "@/components/layout/first-line";
import { useLanguage } from "@/hooks/use-language";
import { usePaintFirstText } from "@/hooks/use-first-text";
import { FIRST_PRODUCTS } from "@/lib/boot/first-text";
import { GRID_PHOTO } from "@/lib/products/grid-photo";
import { Skeleton } from "@scheniders/ui/skeletons";

const PILL = "h-10 items-center gap-2 px-2.5 rounded-full border border-[var(--card-border)] bg-[var(--card-bg)] whitespace-nowrap";

/** A count in the header, as its pill shows it, once its text is in. */
function CountPill({ icon: Icon, field, label }: { icon: LucideIcon; field: string; label: string }) {
    return (
        <div className={`${PILL} hidden in-data-filled:flex`}>
            <Icon className="w-4 h-4 text-muted" aria-hidden />
            <div className="flex items-baseline gap-1.5">
                <FirstLine field={field} className="text-lg font-bold text-foreground leading-none tabular-nums" />
                <span className="text-xs font-medium text-[var(--foreground-muted)]">{label}</span>
            </div>
        </div>
    );
}

/** Everything above the products, at its size. The low-stock strip and the filler row take their room only when the page will show them. */
function FirstHead() {
    const { t } = useLanguage();
    return (
        <div data-first="products" data-row={0} suppressHydrationWarning className="group/head space-y-6">
            <div className="flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 lg:gap-6 flex-wrap">
                <div className="min-w-0 flex-1 space-y-3">
                    <h1 className="text-2xl md:text-3xl xl:text-4xl font-bold text-foreground tracking-tight flex items-center gap-3 flex-wrap">
                        <Package className="w-7 h-7 xl:w-8 xl:h-8 shrink-0" />
                        <span className="truncate">{t("products.title")}</span>
                    </h1>
                    <div className="flex items-center gap-1.5 flex-wrap">
                        <Skeleton className="h-10 w-[91px] rounded-full" />
                        <Skeleton className="h-10 w-28 rounded-full in-data-filled:hidden" />
                        <Skeleton className="h-10 w-36 rounded-full in-data-filled:hidden" />
                        <CountPill icon={Package} field="total" label={t("nav.products")} />
                        <CountPill icon={ShoppingCart} field="sold" label={t("products.sold")} />
                        <Skeleton className="h-10 w-[167px] rounded-full" />
                        <Skeleton className="h-10 w-[204px] rounded-full" />
                    </div>
                </div>
                <div className="flex items-center gap-3 flex-wrap shrink-0">
                    {["w-[120px]", "w-11", "w-[145px]", "w-[140px]"].map((width) => <Skeleton key={width} className={`h-11 rounded-xl ${width}`} />)}
                </div>
            </div>
            <div className="hidden h-[46px] items-center gap-3 rounded-2xl border border-[var(--card-border)] bg-[var(--card-bg)] px-4 text-sm text-foreground group-data-[filled~=alert]/head:flex">
                <span className="w-4 shrink-0" />
                {([["critical", "bg-rose-500", "font-semibold"], ["warning", "bg-amber-500", ""], ["info", "bg-sky-500", ""]] as const).map(([severity, dot, weight]) => (
                    <span key={severity} className="inline-flex items-center gap-1.5 has-[>[data-line]:empty]:hidden">
                        <span className={`h-2 w-2 rounded-full ${dot}`} />
                        <FirstLine field={severity} dir="auto" className={weight} />
                    </span>
                ))}
            </div>
            <div className="flex items-center gap-1.5 text-sm font-medium text-muted">
                <ChevronRight className="w-4 h-4" />
                {t("products.insights.show")}
            </div>
            {/* The page's toolbar stands 11px closer: it carries its own room for sticking to the top. */}
            <Skeleton className="-mt-[11px] h-16 w-full rounded-[20px]" />
            <div className="hidden w-full items-center gap-2.5 rounded-xl border border-[var(--card-border)] bg-[var(--background)] px-4 py-2.5 group-data-[filled~=filler]/head:flex">
                <ChevronRight className="w-4 h-4 text-muted shrink-0" />
                <Layers className="w-4 h-4 text-muted shrink-0" />
                <div className="min-w-0 flex-1">
                    <FirstLine field="filler" dir="auto" className="text-sm font-semibold text-foreground" />
                    <span className="block text-left text-[11px] text-muted truncate">{t("products.filler.hint")}</span>
                </div>
            </div>
        </div>
    );
}

const STOCK_TONE = "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 group-data-[filled=low]/first:bg-amber-500/10 group-data-[filled=low]/first:text-amber-700 dark:group-data-[filled=low]/first:text-amber-300 group-data-[filled=out]/first:bg-rose-500/10 group-data-[filled=out]/first:text-rose-700 dark:group-data-[filled=out]/first:text-rose-300";

/** A product card's outline: once its text is in, the photo, name, price and stock stand where the card has them. */
function FirstProductCard({ row }: { row: number }) {
    return (
        <div data-first="products" data-row={row} suppressHydrationWarning className="group/first overflow-hidden rounded-[20px] bg-[var(--card-bg)] shadow-[var(--card-shadow)]">
            <div className="relative aspect-square bg-gradient-to-br from-[var(--background)] to-[var(--card-border)]">
                <Skeleton className="absolute inset-0 rounded-none in-data-filled:hidden" />
                {/* The script gives it its srcset; React never does. */}
                {/* eslint-disable-next-line @next/next/no-img-element -- filled before React is here, with the srcset next/image makes */}
                <img data-line="photo" data-into="srcset" alt="" loading="lazy" fetchPriority="low" sizes={GRID_PHOTO.sizes} suppressHydrationWarning className="absolute inset-0 hidden h-full w-full object-cover [&[srcset]]:block" />
            </div>
            <div className="p-3 space-y-2">
                <div className="space-y-1.5">
                    <div className="min-h-[2.5em] text-[15px] leading-snug">
                        <Skeleton className="h-4 w-3/4 in-data-filled:hidden" />
                        <FirstLine field="name" dir="auto" className="whitespace-normal line-clamp-2 font-semibold text-foreground" />
                    </div>
                    <Skeleton className="h-5 w-1/2 in-data-filled:hidden" />
                    <FirstLine field="price" className="text-base font-bold leading-tight tabular-nums text-foreground" />
                </div>
                <div className="hidden flex-wrap items-center gap-1.5 text-[11px] font-medium in-data-filled:flex">
                    <FirstLine field="category" dir="auto" className="max-w-[172px] rounded-md border border-[var(--card-border)] bg-[var(--background)] px-2 py-0.5 text-foreground empty:hidden" />
                    <FirstLine field="stock" dir="auto" className={`rounded-lg px-2 py-0.5 empty:hidden ${STOCK_TONE}`} />
                </div>
                <Skeleton className="h-10 w-full rounded-lg" />
            </div>
        </div>
    );
}

/** The products page while it loads: same header, toolbar and card grid, so nothing jumps, with the first products' text once it is read. */
export function ProductsPageSkeleton() {
    usePaintFirstText();
    return (
        <div className="bidi-text space-y-6 p-6 md:p-8" aria-hidden>
            <FirstHead />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                {Array.from({ length: FIRST_PRODUCTS }, (_, i) => <FirstProductCard key={i} row={i + 1} />)}
            </div>
        </div>
    );
}
