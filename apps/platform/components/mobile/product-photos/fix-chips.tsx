"use client";

import { MapPin, Palette, Shapes, Type, type LucideIcon } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import type { PhotoFix } from "@/lib/product-photos/edits";
import { cn } from "@/lib/utils";

const ICON: Record<PhotoFix, LucideIcon> = { writing: Type, color: Palette, shape: Shapes, place: MapPin };

interface FixChipsProps {
    fixes: readonly PhotoFix[];
    value: PhotoFix | null;
    onChange: (fix: PhotoFix | null) => void;
}

/** What is wrong with a new photo, in one tap: the next try is told of it (Ali's vote, 25 Dec 2026). */
export function FixChips({ fixes, value, onChange }: FixChipsProps) {
    const { t } = useLanguage();
    return (
        <div role="group" aria-label={t("photos.fix.title")} className="space-y-2.5">
            <p className="text-base font-bold text-foreground">{t("photos.fix.title")}</p>
            <div className="grid grid-cols-2 gap-2.5">
                {fixes.map((fix) => {
                    const Icon = ICON[fix];
                    const on = fix === value;
                    return (
                        <button
                            key={fix}
                            type="button"
                            aria-pressed={on}
                            onClick={() => onChange(on ? null : fix)}
                            className={cn("flex min-h-14 items-center gap-2.5 rounded-2xl bg-[var(--card-bg)] px-3.5 text-start text-[15px] font-bold leading-tight text-foreground", on && "ring-[3px] ring-[#d91f36]")}
                        >
                            <Icon className={cn("h-5 w-5 shrink-0", on && "text-[#d91f36] dark:text-rose-400")} aria-hidden />
                            {t(`photos.fix.${fix}`)}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
