"use client";

import Link from "next/link";
import { useLanguage } from "@/hooks/use-language";
import { CARD } from "@/components/offers/offers-ui";
import { refusedShare, type ProductReport } from "@/lib/products/product-report";
import { cn } from "@/lib/utils";

const percent = (share: number) => `${Math.round(share * 100)}%`;

/** Of the parcels that reached a door, how many came back, beside the shop's other products. */
export function ReportRefusals({ name, report }: { name: string; report: ProductReport }) {
    const { t } = useLanguage();
    const own = refusedShare(report.outcomes);
    const others = report.others.flatMap((o) => {
        const share = refusedShare(o);
        return share === null ? [] : [{ id: o.id, name: o.name, share }];
    }).sort((a, b) => b.share - a.share);
    const top = Math.max(0.01, own ?? 0, ...others.map((o) => o.share));
    return (
        <section className={cn(CARD, "flex flex-col gap-5 p-7")} data-testid="product-report-refusals">
            <h2 className="text-left text-lg font-black text-foreground">{t("productReport.refusals")}</h2>
            {own === null ? (
                <p className="text-left text-sm text-muted" dir="auto">
                    {t("productReport.noneFinished")}
                </p>
            ) : (
                <>
                    <p className="flex items-baseline gap-3">
                        <span className="text-[52px] font-black leading-none tabular-nums tracking-[-0.04em] text-foreground">{percent(own)}</span>
                        <span className="text-sm font-semibold text-muted" dir="auto">
                            {t("productReport.ofDoor")}
                        </span>
                    </p>
                    {others.length > 0 && (
                        <ul className="flex flex-col gap-2.5">
                            <li>
                                <Bar label={name} share={own} top={top} own />
                            </li>
                            {others.map((o) => (
                                <li key={o.id}>
                                    <Link href={`/products/${o.id}/report`} className="group block rounded-lg">
                                        <Bar label={o.name} share={o.share} top={top} />
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    )}
                </>
            )}
        </section>
    );
}

function Bar({ label, share, top, own = false }: { label: string; share: number; top: number; own?: boolean }) {
    return (
        <span className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)_44px] items-center gap-3 text-sm">
            <span className={cn("truncate text-left", own ? "font-bold text-foreground" : "font-medium text-muted group-hover:text-foreground")} dir="auto" title={label}>
                {label}
            </span>
            <span className="h-3">
                <span className={cn("block h-full min-w-[4px] rounded-r-[4px]", own ? "bg-[#E5243B]" : "bg-[#C9C4BA] dark:bg-[#5C5C5C]")} style={{ width: `${(share / top) * 100}%` }} />
            </span>
            <span className={cn("text-right tabular-nums", own ? "font-bold text-foreground" : "font-semibold text-muted")}>{percent(share)}</span>
        </span>
    );
}
