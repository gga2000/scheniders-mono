"use client";

import { X } from "lucide-react";
import Image from "next/image";
import { useState } from "react";
import { useLanguage } from "@/hooks/use-language";
import { SEASON_LOOK, shownDay, type SeasonNow } from "@/lib/product-photos/seasons";
import { cn } from "@/lib/utils";
import { DISPLAY } from "./display-font";
import { lookPicture } from "./look-picture";

const KEY = "fermi-photo-season-closed";

function closedBefore(): string | null {
    try {
        return window.localStorage.getItem(KEY);
    } catch {
        // Storage switched off: the card shows.
        return null;
    }
}

interface SeasonCardProps {
    now: SeasonNow;
    /** Photos of a season on the shop's products now. */
    inUse: number;
    onOpen: () => void;
}

/** The season that is near, on an example, and the way to photos for it. Closed, it stays away until the next one. */
export function SeasonCard({ now: { season, inDays, ends }, inUse, onOpen }: SeasonCardProps) {
    const { t } = useLanguage();
    const [closed, setClosed] = useState(closedBefore);
    if (closed === ends && inUse === 0) return null;

    const close = () => {
        setClosed(ends);
        try {
            window.localStorage.setItem(KEY, ends);
        } catch {
            // Storage switched off: closed for this visit only.
        }
    };
    return (
        <section data-testid="season-card" className="relative isolate overflow-hidden rounded-[28px] bg-[#1d1715] text-white">
            <Image src={lookPicture(SEASON_LOOK[season])} alt="" width={480} height={480} unoptimized className="aspect-[2/1] w-full object-cover" />
            {inUse === 0 && (
                <button type="button" onClick={close} aria-label={t("photos.pro.close")} className="absolute end-3 top-3 grid h-11 w-11 place-items-center rounded-full bg-[#1d1715]/70 text-white">
                    <X className="h-5 w-5" aria-hidden />
                </button>
            )}
            <div className="space-y-4 p-5">
                <p className="space-y-1">
                    <b className={cn(DISPLAY, "block text-2xl leading-tight")}>{inDays > 0 ? t(`photos.season.${season}.soon`, { count: inDays }) : t(`photos.season.${season}`)}</b>
                    <span className="block text-base leading-relaxed text-white/85">{inUse > 0 ? t("photos.season.up", { count: inUse, date: shownDay(ends) }) : t("photos.season.how", { date: shownDay(ends) })}</span>
                </p>
                <button type="button" onClick={onOpen} className="h-14 w-full rounded-2xl bg-white text-lg font-bold text-[#1d1715]">
                    {t(inUse > 0 ? "photos.season.more" : "photos.season.open")}
                </button>
            </div>
        </section>
    );
}
