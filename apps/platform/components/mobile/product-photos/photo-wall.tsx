"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useLanguage } from "@/hooks/use-language";
import type { NextStep } from "@/lib/product-photos/next-steps";
import type { PhotoResult } from "@/lib/product-photos/results";
import { shelfMatcher, type ShelfProduct } from "@/lib/product-photos/shelf";
import { cn, formatCount } from "@/lib/utils";
import { ShelfSearch } from "./shelf-search";
import { WallTile } from "./wall-tile";

/** Photos drawn at first, and with every "show more": hundreds at once stall a mid-range phone. */
const PAGE = 60;
/** Fewer than this are found on a phone without a search. */
const SEARCH_FROM = 12;

const KINDS = ["all", "pro", "none"] as const;
type Kind = (typeof KINDS)[number];

export interface WallProduct {
    product: ShelfProduct;
    /** Null where professional photos are not offered. */
    step: NextStep | null;
    /** A professional photo is on it now. */
    pro: boolean;
    /** How its new photo sells. */
    result: PhotoResult | null;
}

interface PhotoWallProps {
    /** In the order to show them. */
    wall: readonly WallProduct[];
    /** Professional photos are offered: they can be looked at alone. */
    offered: boolean;
    /** On a computer: the photos come from it, and the search is always there. */
    computer: boolean;
    onTap: (one: WallProduct) => void;
    onSold: (productId: string) => void;
    /** Stands before the first photo. */
    children?: ReactNode;
}

const KIND: Record<Kind, (one: WallProduct) => boolean> = {
    all: () => true,
    pro: ({ pro }) => pro,
    none: ({ product }) => product.photos === 0,
};

/** The shop's products as a wall of their photos: a tap opens one (Ali's pick, 26 Dec 2026: "your photos first"). */
export function PhotoWall({ wall, offered, computer, onTap, onSold, children }: PhotoWallProps) {
    const { t } = useLanguage();
    const [query, setQuery] = useState("");
    const [kind, setKind] = useState<Kind>("all");
    const [drawn, setDrawn] = useState(PAGE);
    const found = useMemo(() => {
        const matches = shelfMatcher(query);
        return wall.filter((one) => KIND[kind](one) && matches(one.product));
    }, [wall, query, kind]);
    const searched = computer || wall.length > SEARCH_FROM;

    return (
        <section className="space-y-4">
            <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div role="tablist" aria-label={t("photos.title")} className="flex gap-6">
                    {KINDS.filter((one) => one !== "pro" || offered).map((one) => {
                        const on = one === kind;
                        return (
                            <button key={one} type="button" role="tab" aria-selected={on} onClick={() => setKind(one)} className={cn("flex h-11 items-center gap-1.5 border-b-[3px] text-base", on ? "border-foreground font-bold text-foreground" : "border-transparent text-[var(--foreground-muted)] hover:text-foreground")}>
                                {t(`photos.wall.kind.${one}`)}
                                <span className="tabular-nums">{formatCount(wall.filter(KIND[one]).length)}</span>
                            </button>
                        );
                    })}
                </div>
                {searched && (
                    <div className="md:w-72">
                        <ShelfSearch query={query} onChange={setQuery} />
                    </div>
                )}
            </div>
            {found.length === 0 && <p className="px-1 py-6 text-center text-base text-[var(--foreground-muted)]">{t(query ? "photos.noMatch" : kind === "none" ? "photos.allDone" : "photos.wall.noPro")}</p>}
            <ul className="grid grid-cols-2 gap-x-3 gap-y-4 empty:hidden md:grid-cols-[repeat(auto-fill,minmax(180px,1fr))] md:gap-x-4 md:gap-y-5">
                {children && kind === "all" && query === "" && <li>{children}</li>}
                {found.slice(0, drawn).map((one) => (
                    <WallTile key={one.product.id} product={one.product} step={one.step} files={computer} onTap={() => onTap(one)} result={one.result} onSold={() => onSold(one.product.id)} />
                ))}
            </ul>
            {found.length > drawn && (
                <button type="button" onClick={() => setDrawn(drawn + PAGE)} className="h-12 w-full rounded-2xl bg-[var(--card-bg)] text-base font-bold text-foreground">{t("photos.pro.more")}</button>
            )}
        </section>
    );
}
