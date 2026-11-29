"use client";

import { motion, useReducedMotion } from "framer-motion";
import { cn } from "@/lib/utils";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { formatWhole } from "@/components/finances/summary/money";
import { PROFIT_COLOR } from "@/components/finances/summary/colors";
import { ratio } from "@/lib/ads-report";
import { CARD, CARD_TITLE, SPEND_COLOR } from "./ads-ui";

interface AdsPathProps {
    spendIqd: number;
    results: number;
    orders: number;
    delivered: number;
}

const EASE_OUT = [0.16, 1, 0.3, 1] as const;

/**
 * «من الإعلان للتسليم»: Meta's purchases, the orders the shop took, and the
 * ones it delivered, each with what one cost in ads. Delivered is the line
 * that decides profit, so it is the one in bold.
 */
export function AdsPath({ spendIqd, results, orders, delivered }: AdsPathProps) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const reduceMotion = useReducedMotion();
    const top = Math.max(results, orders, delivered, 1);
    const rows = [
        { key: "results", label: t("adsPage.path.results"), n: results, each: ratio(spendIqd, results), eachKey: "adsPage.path.perResult", color: SPEND_COLOR },
        { key: "orders", label: t("adsPage.path.orders"), n: orders, each: ratio(spendIqd, orders), eachKey: "adsPage.path.perOrder", color: "#8f8a84" },
        { key: "delivered", label: t("adsPage.path.delivered"), n: delivered, each: ratio(spendIqd, delivered), eachKey: "adsPage.path.perDelivered", color: PROFIT_COLOR },
    ];

    return (
        <section className={cn(CARD, "flex flex-col p-6")} data-testid="ads-path">
            <h2 className={CARD_TITLE} dir={dir}>{t("adsPage.path.title")}</h2>
            <p className="mt-1.5 text-left text-[13.5px] text-muted" dir={dir}>{t("adsPage.path.sub")}</p>
            <div className="mt-5 flex flex-col gap-4">
                {rows.map((row, i) => (
                    <div key={row.key} data-path={row.key}>
                        <div className="flex items-baseline justify-between gap-3 text-[13.5px]">
                            <span className={cn("text-left", row.key === "delivered" && "font-semibold")} dir={dir}>{row.label}</span>
                            <span className="whitespace-nowrap tabular-nums">
                                <b className="font-semibold">{formatWhole(row.n)}</b>
                                {row.each !== null && (
                                    <span className="text-muted">
                                        {" · "}
                                        <span dir={dir}>{t(row.eachKey, { amount: formatWhole(row.each) })}</span>
                                    </span>
                                )}
                            </span>
                        </div>
                        <div className="mt-2 h-2 rounded-full bg-stone-500/10">
                            <motion.div
                                className="h-2 rounded-full"
                                style={{ background: row.color }}
                                initial={reduceMotion ? false : { width: 0 }}
                                animate={{ width: `${(row.n / top) * 100}%` }}
                                transition={{ duration: 0.7, ease: EASE_OUT, delay: 0.1 + i * 0.08 }}
                            />
                        </div>
                    </div>
                ))}
            </div>
            <p className="mt-auto pt-5 text-left text-[12.5px] leading-relaxed text-muted" dir={dir}>{t("adsPage.path.note")}</p>
        </section>
    );
}
