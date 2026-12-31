"use client";

import { X } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { cn } from "@/lib/utils";

/** The page that was photographed, large, to read against the rows. */
export function PagePhoto({ src, onClose, className }: { src: string; onClose: () => void; className?: string }) {
    const { t } = useLanguage();
    return (
        <div className={cn("relative overflow-hidden rounded-[18px] bg-[#1d1715]", className)}>
            {/* eslint-disable-next-line @next/next/no-img-element -- a blob on this device: nothing for the image server */}
            <img src={src} alt={t("wholesale.read.page")} className="size-full object-contain" />
            <button type="button" onClick={onClose} aria-label={t("wholesale.read.hidePage")} className="absolute end-2.5 top-2.5 grid size-11 place-items-center rounded-full bg-white text-[#1d1715] hover:bg-white/85"><X className="size-5" aria-hidden="true" /></button>
        </div>
    );
}
