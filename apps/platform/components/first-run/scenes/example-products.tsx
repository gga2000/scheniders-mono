"use client";

import Image from "next/image";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { cn, formatIQD } from "@/lib/utils";

type Photo = "perfume" | "fabric" | "clothes" | "gift";

interface Item {
    /** public/onboarding/products/<photo>.webp, cut from Fermi's own film; name from `ex.photo.<photo>`. */
    photo: Photo;
    price: number;
    stock: number;
    /** How full the stock bar ends, 0 to 1. */
    left: number;
    state: "selling" | "low" | "out";
}

const ITEMS: readonly Item[] = [
    { photo: "perfume", price: 29_750, stock: 24, left: 0.7, state: "selling" },
    { photo: "fabric", price: 18_000, stock: 3, left: 0.12, state: "low" },
    { photo: "clothes", price: 25_000, stock: 16, left: 0.5, state: "selling" },
    { photo: "gift", price: 15_000, stock: 0, left: 0, state: "out" },
];

const STATE: Record<Item["state"], { chip: string; bar: string }> = {
    selling: { chip: "bg-white/85 text-neutral-900", bar: "bg-neutral-900" },
    low: { chip: "bg-[#ffd29a] text-neutral-900", bar: "bg-[#c9924f]" },
    out: { chip: "bg-[#E5243B] text-white", bar: "bg-[#E5243B]" },
};

/** The Products page when a shop is running: photos, prices, and stock that goes down by itself. Pictures only. */
export function ExampleProducts() {
    const { t } = useLanguage();
    const dir = useTextDir();
    return (
        <div className="pointer-events-none grid select-none grid-cols-2 gap-4 xl:grid-cols-4" aria-hidden="true" data-testid="example-products">
            {ITEMS.map((item, i) => (
                <div key={item.photo} className={cn("overflow-hidden rounded-3xl bg-[var(--card-bg)] shadow-[0_24px_50px_-32px_rgba(0,0,0,0.55)]", i === 0 && "fr-drop")}>
                    <div className="relative h-44 overflow-hidden">
                        <Image src={`/onboarding/products/${item.photo}.webp`} alt="" fill sizes="320px" unoptimized className="object-cover" />
                        <span dir={dir} className={cn("absolute left-3 top-3 rounded-full px-3 py-1 text-xs font-extrabold backdrop-blur-md", STATE[item.state].chip)}>
                            {t(`ex.stock.${item.state}`)}
                        </span>
                    </div>
                    <div className="grid gap-2.5 p-4">
                        <div className="flex items-baseline justify-between gap-2">
                            <span className="text-lg font-extrabold tabular-nums text-foreground">{formatIQD(item.price)}</span>
                            <span dir={dir} className="truncate text-base font-bold text-foreground">{t(`ex.photo.${item.photo}`)}</span>
                        </div>
                        <span className="h-1.5 overflow-hidden rounded-full bg-[var(--background)]">
                            <span className={cn("fr-drain block h-full rounded-full", STATE[item.state].bar)} style={{ ["--fr-left" as string]: item.left }} />
                        </span>
                        <span dir={dir} className="text-left text-sm font-semibold text-muted-foreground">{t("ex.left", { count: item.stock })}</span>
                    </div>
                </div>
            ))}
        </div>
    );
}
