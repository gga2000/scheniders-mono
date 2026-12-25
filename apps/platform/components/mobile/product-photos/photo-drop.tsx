"use client";

import { ImagePlus } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { DISPLAY } from "./display-font";

/** The first thing on a computer: photos already on it, chosen or dragged in. */
export function PhotoDrop({ over, onChoose }: { over: boolean; onChoose: () => void }) {
    const { t } = useLanguage();
    return (
        <section data-testid="photo-drop" className={cn("grid min-h-64 place-items-center content-center gap-5 rounded-[28px] border-2 border-dashed p-8 text-center", over ? "border-[#d91f36] bg-[#d91f36]/8" : "border-foreground/25 bg-[var(--card-bg)]")}>
            <p className="space-y-1.5">
                <b className={cn(DISPLAY, "block text-3xl leading-tight text-foreground")}>{t(over ? "photos.pc.letGo" : "photos.pc.drop")}</b>
                <span className="block text-base text-[var(--foreground-muted)]">{t("photos.pc.dropHow")}</span>
            </p>
            <button type="button" onClick={onChoose} className="flex h-14 items-center gap-2.5 rounded-2xl bg-[#d91f36] px-7 text-lg font-bold text-white hover:bg-[#c01a2f]">
                <ImagePlus className="h-6 w-6" aria-hidden />
                {t("photos.pc.choose")}
            </button>
        </section>
    );
}
