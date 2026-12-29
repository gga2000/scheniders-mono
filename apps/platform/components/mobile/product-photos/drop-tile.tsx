"use client";

import { Upload } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

/** First on the wall of a computer: photos already on it, chosen here or dragged anywhere on the page. */
export function DropTile({ over, onChoose }: { over: boolean; onChoose: () => void }) {
    const { t } = useLanguage();
    return (
        <button
            type="button"
            data-testid="photo-drop"
            onClick={onChoose}
            className={cn("flex aspect-square w-full flex-col items-center justify-center gap-3 rounded-[22px] border-2 border-dashed p-3 text-center text-foreground", over ? "border-[#d91f36] bg-[#d91f36]/10" : "border-foreground/30 hover:border-foreground/60")}
        >
            <span className="grid h-13 w-13 place-items-center rounded-full bg-[#d91f36] text-white">
                <Upload className="h-6 w-6" aria-hidden />
            </span>
            <span>
                <b className="block text-base leading-snug">{t(over ? "photos.pc.letGo" : "photos.pc.drop")}</b>
                <span className="block text-sm text-[var(--foreground-muted)]">{t("photos.pc.choose")}</span>
            </span>
        </button>
    );
}
