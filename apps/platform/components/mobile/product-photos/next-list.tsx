"use client";

import { Camera, ImagePlus, Loader2, RotateCcw, WandSparkles } from "lucide-react";
import { useMemo, useState, type ReactNode } from "react";
import { useLanguage } from "@/hooks/use-language";
import type { NextProduct, NextStep } from "@/lib/product-photos/next-steps";
import { shelfMatcher, type ShelfProduct } from "@/lib/product-photos/shelf";
import { cn } from "@/lib/utils";
import { MOST_ROWS } from "./shelf-list";
import { ShelfRowFace } from "./shelf-row-face";
import { ShelfSearch } from "./shelf-search";

const PILL = "flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-sm font-bold";
const LOOK: Record<NextStep, string> = {
    choose: "bg-[#ffd29a] text-[#1d1715]",
    failed: "bg-foreground/8 text-foreground",
    working: "text-[var(--foreground-muted)]",
    shoot: "bg-foreground text-background",
    make: "bg-foreground text-background",
    done: "bg-foreground/8 text-foreground",
};

interface NextListProps {
    /** In the order to show them (nextSteps). */
    rows: readonly NextProduct[];
    /** The photos come from the computer, not the camera. */
    files: boolean;
    /** Add photos of the merchant's own to a product. */
    onPhotos: (product: ShelfProduct) => void;
    /** Its new photos: to choose from, to wait for, or to ask for again. */
    onOpen: (product: ShelfProduct) => void;
    onMake: (product: ShelfProduct) => void;
}

/** The shop's products, each with the one thing to do next for its photos (Ali's pick, 25 Dec 2026). */
export function NextList({ rows, files, onPhotos, onOpen, onMake }: NextListProps) {
    const { t } = useLanguage();
    const [query, setQuery] = useState("");
    const found = useMemo(() => {
        const matches = shelfMatcher(query);
        return rows.filter(({ product }) => matches(product));
    }, [rows, query]);
    const Add = files ? ImagePlus : Camera;

    const icons: Record<NextStep, ReactNode> = {
        choose: null,
        failed: <RotateCcw className="h-4 w-4" aria-hidden />,
        working: <Loader2 className="h-4 w-4 animate-spin" aria-hidden />,
        shoot: <Add className="h-4 w-4" aria-hidden />,
        make: <WandSparkles className="h-4 w-4" aria-hidden />,
        done: <WandSparkles className="h-4 w-4" aria-hidden />,
    };
    const act = ({ product, step }: NextProduct) => (step === "shoot" ? onPhotos : step === "make" || step === "done" ? onMake : onOpen)(product);

    return (
        <div className="space-y-3">
            <ShelfSearch query={query} onChange={setQuery} />
            {found.length === 0 && <p className="px-1 py-6 text-center text-base text-[var(--foreground-muted)]">{t("photos.noMatch")}</p>}
            <ul className="divide-y divide-[var(--card-border)] overflow-hidden rounded-3xl bg-[var(--card-bg)] empty:hidden">
                {found.slice(0, MOST_ROWS).map((row) => {
                    const { product, step } = row;
                    return (
                        <li key={product.id} data-testid="next-row" data-step={step} className="flex items-center">
                            <button type="button" onClick={() => act(row)} className="flex min-h-[72px] min-w-0 flex-1 items-center gap-3 py-2.5 ps-3 text-start active:bg-foreground/5">
                                <ShelfRowFace product={product}>{step === "choose" || step === "failed" || step === "done" ? t(`photos.next.${step}.said`) : undefined}</ShelfRowFace>
                                <span className={cn(PILL, LOOK[step], step === "shoot" && "me-3")}>
                                    {icons[step]}
                                    {step === "shoot" ? t(files ? "photos.add.more" : "photos.shoot") : t(`photos.next.${step}`)}
                                </span>
                            </button>
                            {step !== "shoot" && (
                                <button type="button" onClick={() => onPhotos(product)} aria-label={t("photos.next.photos", { name: product.name })} title={t("photos.add.more")} className="grid h-12 w-12 shrink-0 place-items-center text-[var(--foreground-muted)] active:bg-foreground/5">
                                    <Add className="h-5 w-5" aria-hidden />
                                </button>
                            )}
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}
