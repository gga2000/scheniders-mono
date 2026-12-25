"use client";

import { Camera, ChevronLeft, ChevronRight, Package, Plus, SlidersHorizontal } from "lucide-react";
import type { ReactNode } from "react";
import { balooArabic } from "@/app/fonts/baloo";
import { QuietLink } from "@/components/layout/quiet-link";
import { PhoneEmpty } from "@/components/mobile/shell/phone-empty";
import { phoneRow } from "@/components/mobile/shell/phone-line";
import { PHONE_DISPLAY, PHONE_LOOK } from "@/components/mobile/shell/phone-look";
import { PhonePills } from "@/components/mobile/shell/phone-pills";
import { PhoneSearchField } from "@/components/mobile/shell/phone-search-field";
import { useLanguage } from "@/hooks/use-language";
import { FULL_PRODUCTS_HREF } from "@/lib/products/full-page";
import { SHELF_FILTERS, type ShelfFilter } from "@/lib/products/phone-shelf";
import { cn } from "@/lib/utils";

// The parts of the phone's Products tab that its loading page has too
// (products-outline.tsx), so what is read first stays where it is when the page takes over.

export const SHELF = {
    page: cn(balooArabic.variable, "space-y-3 px-4 pb-6 pt-1"),
    list: "overflow-hidden rounded-[24px] bg-(--card-bg)",
    row: "flex items-center gap-3 px-3 py-2.5",
    /** Between two rows. */
    line: "border-t border-(--card-border)/60",
    opens: "flex min-w-0 flex-1 items-center gap-3 active:opacity-70",
    // The start of a name stands beside the photo, in whichever language it is.
    name: "line-clamp-2 whitespace-normal text-[16px] font-bold leading-snug text-foreground rtl:text-right",
    price: "tabular-nums",
    stock: "grid h-12 min-w-16 shrink-0 place-content-center justify-items-center gap-1 rounded-2xl px-3",
    count: "text-[20px] font-extrabold leading-none tabular-nums",
    stockLabel: "text-[12px] font-bold leading-none",
} as const;

/** The part of a row that opens the product: its photo, name and price, and whether the store hides it. */
export function ShelfRowBody({ photo, name, price, hidden }: Record<"photo" | "name" | "price" | "hidden", ReactNode>) {
    return (
        <>
            <span className="relative grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-2xl bg-foreground/[0.06] text-(--foreground-muted)">
                {photo}
            </span>
            <span className="min-w-0 flex-1">
                {name}
                <span className="mt-0.5 flex items-center gap-2 text-[15px] font-semibold text-(--foreground-muted)">{price}{hidden}</span>
            </span>
        </>
    );
}

interface ShelfTopProps {
    /** Shows the ways to change the shelf. */
    mayEdit: boolean;
    query: string;
    onQuery: (query: string) => void;
    filter: ShelfFilter;
    onFilter: (filter: ShelfFilter) => void;
    /** Null until the products are in. */
    counts: Record<ShelfFilter, number> | null;
    /** The page is opening: the first text (its entry `shelf`) brings the numbers, and takes away what this person may not change. */
    opening?: boolean;
}

/** Over the list: the camera, the search and the filters. */
export function ShelfTop({ mayEdit, query, onQuery, filter, onFilter, counts, opening = false }: ShelfTopProps) {
    const { t, language } = useLanguage();
    const Chevron = language === "ar" ? ChevronLeft : ChevronRight;
    const unlessReadOnly = opening && "group-data-[filled=read]/shelf:hidden";
    return (
        <div {...(opening && phoneRow("shelf"))} className="group/shelf space-y-3">
            {mayEdit && (
                <QuietLink
                    href="/products/photos"
                    className={cn("flex min-h-[64px] items-center gap-3 rounded-[24px] px-5 text-white active:scale-[0.99]", unlessReadOnly)}
                    style={{ background: PHONE_LOOK.red }}
                >
                    <Camera className="h-6 w-6 shrink-0" aria-hidden="true" />
                    <span className={cn(PHONE_DISPLAY, "flex-1 text-[19px] font-bold")}>{t("phone.products.photos")}</span>
                    <Chevron className="h-5 w-5 opacity-80" aria-hidden="true" />
                </QuietLink>
            )}

            <div className="flex items-center gap-2">
                <PhoneSearchField value={query} onChange={onQuery} placeholder={t("phone.products.search")} clearLabel={t("phone.products.clearSearch")} />
                <QuietLink
                    href={FULL_PRODUCTS_HREF}
                    aria-label={t("phone.products.fullTools")}
                    className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-(--card-bg) text-foreground active:scale-95"
                >
                    <SlidersHorizontal className="h-5 w-5" aria-hidden="true" />
                </QuietLink>
                {mayEdit && (
                    <QuietLink
                        href="/products/new"
                        aria-label={t("products.addProduct")}
                        className={cn("grid h-12 w-12 shrink-0 place-items-center rounded-full text-white active:scale-95", unlessReadOnly)}
                        style={{ background: PHONE_LOOK.ink }}
                    >
                        <Plus className="h-5 w-5" strokeWidth={2.4} aria-hidden="true" />
                    </QuietLink>
                )}
            </div>

            <PhonePills
                className="-mx-4 -my-2"
                opening={opening}
                pills={SHELF_FILTERS.map(({ id, labelKey }) => ({
                    id,
                    label: t(labelKey),
                    count: counts && counts[id],
                    on: filter === id,
                    pick: () => onFilter(id),
                }))}
            />
        </div>
    );
}

/** A shop without products. */
export function ShelfEmpty({ onAdd }: { onAdd?: () => void }) {
    const { t } = useLanguage();
    return (
        <PhoneEmpty
            name="noProducts"
            icon={Package}
            title={t("phone.products.none")}
            action={onAdd && { label: t("products.firstRun.cta"), onClick: onAdd }}
        />
    );
}
