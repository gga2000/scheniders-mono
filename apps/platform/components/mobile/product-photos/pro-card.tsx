"use client";

import { Loader2, TriangleAlert } from "lucide-react";
import Image from "next/image";
import { ThumbImg } from "@scheniders/ui/thumb-img";
import { useLanguage } from "@/hooks/use-language";
import type { PhotoEdits } from "@/hooks/use-photo-edits";
import { cn } from "@/lib/utils";
import { DISPLAY } from "./display-font";
import { ProCost } from "./pro-cost";

/** How many of the new photos the gold card shows. */
const PEEK = 3;

const LINE = "flex w-full items-center gap-2.5 rounded-2xl bg-[var(--card-bg)] px-4 py-3 text-start text-sm font-medium leading-relaxed text-foreground";

interface ProCardProps {
    edits: PhotoEdits;
    /** Photos already on their products that will be asked for in a moment. */
    asking: number;
    onPick: () => void;
    onCompare: () => void;
}

/** Professional photos on the photo page: new ones to look at, ones on their way, or the offer to make some. */
export function ProCard({ edits: { offer, groups }, asking, onPick, onCompare }: ProCardProps) {
    const { t } = useLanguage();
    const ready = groups.filter((group) => group.state === "ready");
    const failed = groups.filter((group) => group.state === "failed").length;
    const working = groups.length - ready.length - failed + asking;

    if (ready.length > 0) {
        return (
            <button type="button" data-testid="pro-card" onClick={onCompare} className="block w-full rounded-[28px] bg-[#ffd29a] p-5 text-start text-[#1d1715]">
                <span className="flex items-center gap-4">
                    <span className="min-w-0 flex-1 space-y-1">
                        <b className={cn(DISPLAY, "block text-2xl leading-tight")}>{t("photos.pro.ready", { count: ready.length })}</b>
                        <span className="block text-base font-medium">{t("photos.pro.look")}</span>
                    </span>
                    <span className="flex shrink-0">
                        {ready.slice(0, PEEK).map((group) => (
                            <ThumbImg key={group.key} src={group.ready[group.ready.length - 1].result_url} size={64} alt="" className="-ms-8 h-16 w-16 rounded-2xl object-cover ring-[3px] ring-[#ffd29a] first:ms-0" />
                        ))}
                    </span>
                </span>
                {working > 0 && (
                    <span className="mt-4 flex items-center gap-2 border-t border-[#1d1715]/15 pt-3 text-sm font-medium">
                        <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden />
                        {t("photos.pro.working", { count: working })}
                    </span>
                )}
            </button>
        );
    }
    if (working > 0) {
        return (
            <button type="button" data-testid="pro-card" onClick={onCompare} disabled={groups.length === 0} className={LINE}>
                <Loader2 className="h-5 w-5 shrink-0 animate-spin" aria-hidden />
                {t("photos.pro.working", { count: working })}
            </button>
        );
    }
    if (failed > 0) {
        return (
            <button type="button" data-testid="pro-card" onClick={onCompare} className={LINE}>
                <TriangleAlert className="h-5 w-5 shrink-0" aria-hidden />
                <span className="min-w-0 flex-1">{t("photos.pro.failed", { count: failed })}</span>
                <b>{t("photos.pro.see")}</b>
            </button>
        );
    }
    return (
        <button type="button" data-testid="pro-card" onClick={onPick} className="flex w-full items-center gap-4 rounded-[28px] bg-[var(--card-bg)] p-5 text-start">
            <span className="min-w-0 flex-1 space-y-1">
                <b className={cn(DISPLAY, "block text-2xl leading-tight text-foreground")}>{t("photos.pro.title")}</b>
                <span className="block text-sm leading-relaxed text-[var(--foreground-muted)]">
                    <ProCost offer={offer} />
                </span>
            </span>
            {/* A real one, of a made-up bottle: from the shop counter to a shop photo. */}
            <span className="flex shrink-0 items-center">
                <Image src="/assets/pro-photo-before.webp" alt="" width={64} height={64} unoptimized className="rounded-2xl" />
                <Image src="/assets/pro-photo-after.webp" alt="" width={88} height={88} unoptimized className="-ms-6 rounded-2xl ring-[3px] ring-[var(--card-bg)]" />
            </span>
        </button>
    );
}
