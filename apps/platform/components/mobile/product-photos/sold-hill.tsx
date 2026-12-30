"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import { HILL_TONES, HillChart } from "@scheniders/ui/hill-chart";
import { useLanguage } from "@/hooks/use-language";
import { perHundred, type PhotoCount } from "@/lib/product-photos/results";
import { cn } from "@/lib/utils";
import { DISPLAY } from "./display-font";

/** The good news: orders of every 100 visitors, with the old photo and with the new one, as one hill. */
export function SoldHill({ old, now }: { old: PhotoCount; now: PhotoCount }) {
    const { t, language } = useLanguage();
    const Then = language === "ar" ? ArrowLeft : ArrowRight;
    const was = perHundred(old);
    const is = perHundred(now);
    return (
        <section data-testid="sold-more" style={{ background: HILL_TONES.red.sky }} className="overflow-hidden rounded-[28px] text-white">
            <div className="px-5 pt-5">
                <h2 className="text-base font-bold text-white">{t("photos.sold.perHundred")}</h2>
                <p className={cn(DISPLAY, "mt-1 flex items-center gap-3 tabular-nums leading-none")}>
                    <span className="text-[34px] text-white/70">{was}</span>
                    <Then className="h-7 w-7" strokeWidth={3} aria-label={t("photos.sold.became")} />
                    <span className="text-[68px] text-[#ffd29a]">{is}</span>
                </p>
            </div>
            <HillChart
                points={[
                    { label: t("photos.sold.oldPhoto"), value: was, text: "" },
                    { label: t("photos.sold.newPhoto"), value: is, text: "" },
                ]}
                label={t("photos.sold.perHundred")}
                highlight={1}
                className="h-[200px]"
            />
        </section>
    );
}
