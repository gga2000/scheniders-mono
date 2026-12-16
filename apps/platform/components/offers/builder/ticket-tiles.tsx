"use client";

import { useLanguage } from "@/hooks/use-language";
import { formatIQD } from "@/lib/utils";
import { ProductThumb } from "../offers-ui";

/* The pictures inside the offer ticket's three tiles: the products it is
 * on, the order it needs, and the days it runs. */

const PHOTOS = 5;

/** The offer's products as overlapping photos with a count. */
export function TilePhotos({ images }: { images: ReadonlyArray<string | null | undefined> }) {
    const more = images.length - PHOTOS;
    return (
        <span className="flex items-center ps-2" data-testid="ob-tile-photos">
            {images.slice(0, PHOTOS).map((src, i) => (
                <span
                    key={i}
                    className="-ms-2 rounded-[14px] ring-[3px] ring-[var(--card-bg)] motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-90"
                    style={{ transform: `rotate(${((i % 3) - 1) * 4}deg)`, animationDelay: `${i * 40}ms`, animationFillMode: "both" }}
                >
                    <ProductThumb src={src} size={48} className="rounded-[14px]" />
                </span>
            ))}
            {more > 0 && (
                <span className="-ms-2 grid h-12 min-w-12 place-items-center rounded-[14px] bg-[#EFFF00] px-2 text-sm font-black tabular-nums text-[#1E1E1E] ring-[3px] ring-[var(--card-bg)]">
                    +{more}
                </span>
            )}
        </span>
    );
}

/** The order the offer needs, as one big figure over a bar that a typical
 *  one-piece order fills part of. */
export function TileTarget({ big, typical, target }: { big: string; typical: number | null; target: number | null }) {
    const fill = target && typical ? Math.min(100, (typical / target) * 100) : null;
    return (
        <span className="flex w-full flex-col gap-2.5">
            <span className="text-left text-[30px] font-black leading-none tracking-[-0.03em] tabular-nums" data-testid="ob-tile-target">
                {big}
            </span>
            {fill !== null && (
                <span className="relative h-2 w-full overflow-hidden rounded-full bg-[var(--card-border)]" aria-hidden="true">
                    <span className="absolute inset-y-0 left-0 rounded-full bg-[var(--ink)] transition-[width] duration-300 dark:bg-[#EFFF00]" style={{ width: `${fill}%` }} />
                    <span className="absolute inset-y-0 right-0 w-2 rounded-full bg-[#EFFF00]" />
                </span>
            )}
        </span>
    );
}

const shown = (day: string): string => day.replaceAll("-", "/");

/** The days the offer runs: a start chip, a line, an end chip. */
export function TileDates({ startsOn, endsOn }: { startsOn: string | null; endsOn: string | null }) {
    const { t } = useLanguage();
    return (
        <span className="flex w-full items-center gap-2" data-testid="ob-tile-dates">
            <span className="shrink-0 rounded-xl bg-[var(--ink)] px-3 py-2 text-sm font-bold tabular-nums text-white dark:bg-[#EFFF00] dark:text-[#1E1E1E]">
                {startsOn ? shown(startsOn) : t("ob.when.today")}
            </span>
            <span className="relative h-0.5 flex-1 bg-[repeating-linear-gradient(90deg,var(--ink)_0_6px,transparent_6px_11px)] opacity-40" aria-hidden="true" />
            <span className="shrink-0 rounded-xl border-2 border-[var(--ink)] px-3 py-1.5 text-sm font-bold tabular-nums dark:border-[#EFFF00]">{endsOn ? shown(endsOn) : "∞"}</span>
        </span>
    );
}

/** The amount a typical one-piece order is short of the target, for the
 *  line under the target tile. */
export const shortBy = (typical: number | null, target: number | null): string | null => (typical && target && typical < target ? formatIQD(target - typical) : null);
