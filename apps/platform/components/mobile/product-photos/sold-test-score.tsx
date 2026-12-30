"use client";

import { useState } from "react";
import { useLanguage } from "@/hooks/use-language";
import { testProgress, type PhotoCount, type PhotoResult } from "@/lib/product-photos/results";
import { cn, formatCount } from "@/lib/utils";
import { DISPLAY } from "./display-font";
import { SoldBar } from "./sold-bar";

/** The running fair test: what each photo sold so far, and how long it still takes. */
export function SoldTestScore({ result }: { result: PhotoResult }) {
    const { t } = useLanguage();
    const [now] = useState(() => Date.now());
    const done = testProgress(result, now);
    const { test_new: fresh, test_old: old } = result;
    const ahead = fresh.bought === old.bought ? null : fresh.bought > old.bought ? "new" : "old";
    const side = (count: PhotoCount) => (
        <p className="min-w-0 text-center">
            <b className={cn(DISPLAY, "block text-[44px] tabular-nums leading-none text-foreground")}>{formatCount(count.bought)}</b>
            <span className="mt-1.5 block text-sm tabular-nums text-[var(--foreground-muted)]">
                {t("photos.sold.orderWord", { count: count.bought })} {t("photos.sold.ofSeen", { count: formatCount(count.seen) })}
            </span>
        </p>
    );
    return (
        <section data-testid="sold-test" className="space-y-4 rounded-[24px] bg-[var(--card-bg)] p-5">
            <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                {side(fresh)}
                <b className={cn("rounded-full px-3.5 py-1.5 text-[15px]", ahead === "new" ? "bg-[#ffd29a] text-[#1d1715]" : "bg-foreground/8 text-foreground")}>
                    {t(ahead ? `photos.sold.ahead.${ahead}` : "photos.sold.ahead.none")}
                </b>
                {side(old)}
            </div>
            <SoldBar done={done} label={t("photos.sold.testBar")} />
            <p className="text-sm leading-relaxed text-[var(--foreground-muted)]">{t(done < 1 ? "photos.sold.testNeeds" : "photos.sold.testClose")}</p>
        </section>
    );
}
