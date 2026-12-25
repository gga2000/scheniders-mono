"use client";

import { Check } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { BACKGROUND_COLOR, PHOTO_BACKGROUNDS, type PhotoBackground } from "@/lib/product-photos/edits";
import { cn } from "@/lib/utils";

/** The plain backgrounds, each with a bottle standing on it: a backdrop, not a pot of paint. */
export function BackgroundPicker({ value, onChange }: { value: PhotoBackground; onChange: (background: PhotoBackground) => void }) {
    const { t } = useLanguage();
    return (
        <div role="radiogroup" aria-label={t("photos.pro.background")} className="space-y-2.5">
            <p className="text-base font-bold text-foreground">{t("photos.pro.background")}</p>
            <div className="grid grid-cols-3 gap-2.5">
                {PHOTO_BACKGROUNDS.map((background) => {
                    const on = background === value;
                    return (
                        <button key={background} type="button" role="radio" aria-checked={on} onClick={() => onChange(background)} className="space-y-1.5">
                            <span
                                style={{ backgroundColor: BACKGROUND_COLOR[background] }}
                                className={cn("relative grid h-20 place-items-center rounded-2xl border border-black/10", on && "ring-[3px] ring-[#d91f36]")}
                            >
                                <svg viewBox="0 0 40 48" aria-hidden className="h-12 w-10 fill-[#1d1715]">
                                    <ellipse cx="20" cy="44" rx="16" ry="3" opacity="0.16" />
                                    <rect x="15.5" y="3" width="9" height="8" rx="2" />
                                    <rect x="8" y="12.5" width="24" height="31" rx="6" />
                                    <rect x="13" y="22" width="14" height="11" rx="1.5" className="fill-white/90" />
                                </svg>
                                {on && (
                                    <span className="absolute end-1.5 top-1.5 grid h-6 w-6 place-items-center rounded-full bg-[#d91f36] text-white">
                                        <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />
                                    </span>
                                )}
                            </span>
                            <span className={cn("block text-sm text-foreground", on ? "font-bold" : "font-medium")}>{t(`photos.pro.background.${background}`)}</span>
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
