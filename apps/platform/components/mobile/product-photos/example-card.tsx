"use client";

import { Images } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import type { PhotoEditOffer } from "@/lib/product-photos/edits";
import { cn } from "@/lib/utils";
import { DISPLAY } from "./display-font";
import { ExampleReveal } from "./example-reveal";
import { ProCost } from "./pro-cost";

/** What professional photos are, shown on an example, and the way to make many at one go. */
export function ExampleCard({ offer, onMany }: { offer: PhotoEditOffer; onMany: () => void }) {
    const { t } = useLanguage();
    return (
        <section data-testid="example-card" className="space-y-4 rounded-[28px] bg-[var(--card-bg)] p-5">
            <div className="flex items-center gap-4">
                <p className="min-w-0 flex-1 space-y-1">
                    <b className={cn(DISPLAY, "block text-2xl leading-tight text-foreground")}>{t("photos.pro.title")}</b>
                    <span className="block text-sm leading-relaxed text-[var(--foreground-muted)]">
                        <ProCost offer={offer} />
                    </span>
                </p>
                <ExampleReveal className="w-36 shrink-0" />
            </div>
            <button type="button" onClick={onMany} className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl border border-foreground/20 text-base font-bold text-foreground active:bg-foreground/5">
                <Images className="h-5 w-5" aria-hidden />
                {t("photos.next.several")}
            </button>
        </section>
    );
}
