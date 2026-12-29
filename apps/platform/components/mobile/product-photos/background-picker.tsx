"use client";

import { useLanguage } from "@/hooks/use-language";
import { BACKGROUND_COLOR, PHOTO_BACKGROUNDS, type PhotoBackground } from "@/lib/product-photos/edits";
import { cn } from "@/lib/utils";
import { CHOSEN } from "./pick-tick";

/** The plain backgrounds, as round dots of their colour. The chosen one is named. */
export function BackgroundPicker({ value, onChange }: { value: PhotoBackground; onChange: (background: PhotoBackground) => void }) {
    const { t } = useLanguage();
    return (
        <div role="radiogroup" aria-label={t("photos.pro.background")} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
            <p className="text-base text-foreground">
                <b className="block leading-tight">{t("photos.studio.background")}</b>
                <span className="block text-[13px] text-[var(--foreground-muted)]">{t(`photos.pro.background.${value}`)}</span>
            </p>
            <div className="-mx-1 flex">
                {PHOTO_BACKGROUNDS.map((background) => (
                    <button key={background} type="button" role="radio" aria-checked={background === value} aria-label={t(`photos.pro.background.${background}`)} title={t(`photos.pro.background.${background}`)} onClick={() => onChange(background)} className="grid h-12 w-11 place-items-center">
                        <span style={{ backgroundColor: BACKGROUND_COLOR[background] }} className={cn("block h-8 w-8 rounded-full border border-black/15", background === value && CHOSEN)} />
                    </button>
                ))}
            </div>
        </div>
    );
}
