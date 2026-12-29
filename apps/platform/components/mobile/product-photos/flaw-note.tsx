"use client";

import { Aperture, Moon } from "lucide-react";
import type { ReactNode } from "react";
import { useLanguage } from "@/hooks/use-language";
import type { PhotoFlaw } from "@/lib/product-photos/photo-check";

/** What is wrong with a photo and how to take a better one. Only advice: it never stops anything. `children`: what can be done about it. */
export function FlawNote({ flaw, children }: { flaw: PhotoFlaw; children?: ReactNode }) {
    const { t } = useLanguage();
    const Icon = flaw === "dark" ? Moon : Aperture;
    return (
        <div role="status" data-testid="flaw-note" data-flaw={flaw} className="space-y-3 rounded-3xl bg-[#ffd29a] p-4 text-[#1d1715]">
            <div className="flex items-start gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#1d1715] text-[#ffd29a]">
                    <Icon className="h-5 w-5" aria-hidden />
                </span>
                <p className="min-w-0">
                    <b className="block text-base leading-snug">{t(`photos.flaw.${flaw}`)}</b>
                    <span className="block text-sm leading-relaxed">{t(`photos.flaw.${flaw}How`)}</span>
                </p>
            </div>
            {children}
        </div>
    );
}
