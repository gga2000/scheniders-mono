"use client";

import { useLanguage } from "@/hooks/use-language";
import { BEFORE_NEEDED, VISITORS_NEEDED, perHundred, sidesOf, verdictOf, type PhotoResult } from "@/lib/product-photos/results";
import { cn, formatCount } from "@/lib/utils";
import { DISPLAY } from "./display-font";
import { SoldBar } from "./sold-bar";
import { SoldHill } from "./sold-hill";
import { SoldTestScore } from "./sold-test-score";

/** What the numbers say of a new photo, in one card. Bad news is said as plainly as good. */
export function SoldVerdict({ result }: { result: PhotoResult }) {
    const { t } = useLanguage();
    const { kind } = verdictOf(result);
    const sides = sidesOf(result);
    if (kind === "testing") return <SoldTestScore result={result} />;
    if (kind === "more") return <SoldHill old={sides.old} now={sides.new} />;
    if (kind === "less") {
        return (
            <section data-testid="sold-less" className="rounded-[28px] bg-[#1d1715] p-6 text-white">
                <h2 className={cn(DISPLAY, "text-[30px] leading-tight text-white")}>{t("photos.sold.less")}</h2>
                <p className="mt-1.5 text-base leading-relaxed text-white/80">
                    {t("photos.sold.lessNumbers")} <b className="tabular-nums text-[#ffd29a]">{perHundred(sides.old)}</b>
                    {t("photos.sold.lessNew")} <b className="tabular-nums text-white">{perHundred(sides.new)}</b>.
                </p>
            </section>
        );
    }
    const seen = result.after.seen;
    return (
        <section data-testid={`sold-${kind}`} className="space-y-3 rounded-[24px] bg-[var(--card-bg)] p-5">
            <h2 className={cn(DISPLAY, "text-[24px] leading-tight text-foreground")}>{t(`photos.sold.${kind}`)}</h2>
            {kind === "waiting" && <SoldBar done={Math.min(1, seen / VISITORS_NEEDED)} label={t("photos.sold.waiting")} />}
            <p className="text-base leading-relaxed text-[var(--foreground-muted)]">
                {kind === "waiting"
                    ? t("photos.sold.waitingHow", { seen: formatCount(seen), needed: formatCount(VISITORS_NEEDED) })
                    : kind === "same"
                      ? t("photos.sold.sameHow", { old: perHundred(sides.old), new: perHundred(sides.new) })
                      : t("photos.sold.no_beforeHow", { needed: formatCount(BEFORE_NEEDED) })}
            </p>
        </section>
    );
}
