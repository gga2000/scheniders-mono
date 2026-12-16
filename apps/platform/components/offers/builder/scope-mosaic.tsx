"use client";

import { useTextDir } from "@/hooks/use-language";
import { ProductThumb } from "../offers-ui";

const SHOWN = 9;

/** The products an offer covers as a fanned row of photos with a count:
 *  the store or group made visible instead of an empty card. */
export function ScopeMosaic({ images, label }: { images: ReadonlyArray<string | null | undefined>; label: string }) {
    const dir = useTextDir();
    const more = images.length - SHOWN;
    return (
        <div className="flex flex-col gap-3 rounded-2xl bg-[var(--card-border)]/25 p-4" data-testid="ob-scope-mosaic">
            <div className="flex items-center ps-2">
                {images.slice(0, SHOWN).map((src, i) => (
                    <span
                        key={i}
                        className="-ms-2 rounded-[14px] ring-[3px] ring-[var(--card-bg)] transition-transform duration-200 hover:z-10 hover:-translate-y-1 motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-90"
                        style={{ transform: `rotate(${((i % 3) - 1) * 3}deg)`, animationDelay: `${i * 35}ms`, animationFillMode: "both" }}
                    >
                        <ProductThumb src={src} size={46} className="rounded-[14px]" />
                    </span>
                ))}
                {more > 0 && (
                    <span className="-ms-2 grid h-[46px] min-w-[46px] place-items-center rounded-[14px] bg-[var(--ink)] px-2 text-xs font-bold tabular-nums text-white ring-[3px] ring-[var(--card-bg)] dark:bg-[#EFFF00] dark:text-[#121212]">
                        +{more}
                    </span>
                )}
            </div>
            <p className="text-left text-sm font-semibold" dir={dir}>
                {label}
            </p>
        </div>
    );
}
