"use client";

import { Check } from "lucide-react";
import { ThumbImg } from "@scheniders/ui/thumb-img";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";
import { DISPLAY } from "./display-font";

/** How many of the new photos fit under the number. */
const PEEK = 6;

interface CompareEndProps {
    /** The new photos put on their products just now. */
    used: readonly string[];
    /** There was something to choose from. */
    decided: boolean;
    /** Said under the number, and on the way to more, where they are not single clean photos. */
    words?: { used: "photos.set.end"; more: "photos.set.another" };
    onMore: () => void;
    onClose: () => void;
}

/** Nothing is left to choose: what came of it, and the two ways on. */
export function CompareEnd({ used, decided, words, onMore, onClose }: CompareEndProps) {
    const { t } = useLanguage();
    return (
        <div data-testid="compare-end" className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-[#d91f36] px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-[max(28px,env(safe-area-inset-top))] text-white">
            <div className="flex flex-1 flex-col items-center justify-center gap-7 py-6 text-center">
                {used.length > 0 ? (
                    <>
                        <p>
                            <span className={cn(DISPLAY, "block animate-pop-in text-[120px] leading-[0.95] tabular-nums")}>{used.length}</span>
                            <span className={cn(DISPLAY, "block text-3xl leading-tight")}>{t(words?.used ?? "photos.compare.endUsed", { count: used.length })}</span>
                        </p>
                        <div className="flex flex-wrap justify-center gap-2.5">
                            {used.slice(-PEEK).map((url) => (
                                <ThumbImg key={url} src={url} size={96} alt="" className="h-24 w-24 rounded-2xl object-cover" />
                            ))}
                        </div>
                    </>
                ) : (
                    <>
                        <span className="grid h-20 w-20 place-items-center rounded-full bg-white/15">
                            <Check className="h-9 w-9" strokeWidth={3} aria-hidden />
                        </span>
                        <p className="space-y-2">
                            <span className={cn(DISPLAY, "block text-4xl leading-tight")}>{t("photos.compare.end")}</span>
                            <span className="block text-lg leading-relaxed">{t(decided ? "photos.compare.endNone" : "photos.compare.nothing")}</span>
                        </p>
                    </>
                )}
            </div>
            <div className="mx-auto w-full max-w-xl space-y-2.5">
                <button type="button" onClick={onMore} className="h-14 w-full rounded-2xl bg-[#ffd29a] text-lg font-bold text-[#1d1715]">{t(words?.more ?? "photos.compare.more")}</button>
                <button type="button" onClick={onClose} className="h-14 w-full rounded-2xl text-base font-bold text-white active:bg-white/10">{t("photos.compare.home")}</button>
            </div>
        </div>
    );
}
