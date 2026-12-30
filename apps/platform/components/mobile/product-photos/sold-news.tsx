"use client";

import { X } from "lucide-react";
import { useState } from "react";
import { ThumbImg } from "@scheniders/ui/thumb-img";
import { useLanguage } from "@/hooks/use-language";
import { byNews, perHundred, sidesOf, verdictOf, type PhotoResult } from "@/lib/product-photos/results";
import { cn } from "@/lib/utils";
import { DISPLAY } from "./display-font";

const KEY = "fermi-photo-news-seen";

const newsOf = (result: PhotoResult): string => `${result.id}:${verdictOf(result).kind}`;

function seenBefore(): string[] {
    try {
        return (window.localStorage.getItem(KEY) ?? "").split(" ").filter(Boolean);
    } catch {
        // Storage switched off: the news shows.
        return [];
    }
}

interface SoldNewsProps {
    results: readonly PhotoResult[];
    names: ReadonlyMap<string, string>;
    onOpen: (productId: string) => void;
}

/** What a new photo did for sales, told once: opened or closed, it stays away until there is something else to tell. */
export function SoldNews({ results, names, onOpen }: SoldNewsProps) {
    const { t } = useLanguage();
    const [seen, setSeen] = useState(seenBefore);
    const news = byNews(results).find((result) => {
        const { kind } = verdictOf(result);
        return (kind === "more" || kind === "less") && names.has(result.product_id) && !seen.includes(newsOf(result));
    });
    if (!news) return null;
    const { kind } = verdictOf(news);
    const sides = sidesOf(news);
    const told = () => {
        // Only of photos still followed, so the list cannot grow forever.
        const known = new Set(results.map(newsOf));
        const next = [...seen.filter((one) => known.has(one)), newsOf(news)];
        setSeen(next);
        try {
            window.localStorage.setItem(KEY, next.join(" "));
        } catch {
            // Storage switched off: told for this visit only.
        }
    };
    const more = kind === "more";
    return (
        <div data-testid="sold-news" className={cn("relative rounded-[28px]", more ? "bg-[#ffd29a] text-[#1d1715]" : "bg-[#1d1715] text-white")}>
            <button
                type="button"
                onClick={() => {
                    told();
                    onOpen(news.product_id);
                }}
                className="flex w-full items-center gap-4 p-3 text-start"
            >
                <ThumbImg src={more ? news.new_url : news.old_url} size={128} alt="" className="h-28 w-28 shrink-0 rounded-[20px] object-cover" />
                <span className="min-w-0 flex-1 pe-9">
                    <b className={cn(DISPLAY, "block text-[25px] leading-tight")}>{t(more ? "photos.sold.newsMore" : "photos.sold.less")}</b>
                    <span className="mt-1 block text-[15px] leading-snug">{t(more ? "photos.sold.newsHow" : "photos.sold.newsLess", { name: names.get(news.product_id) ?? "", new: perHundred(sides.new), old: perHundred(sides.old) })}</span>
                </span>
            </button>
            <button type="button" onClick={told} aria-label={t("photos.pro.close")} className="absolute end-1 top-1 grid h-11 w-11 place-items-center">
                <X className="h-5 w-5" aria-hidden />
            </button>
        </div>
    );
}
