"use client";

import Link from "next/link";
import { InfoTip } from "@/components/finances/summary/info-tip";
import { LOSS_COLOR, PROFIT_COLOR } from "@/components/finances/summary/colors";
import { formatWhole } from "@/components/finances/summary/money";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import type { AdLimit } from "@/lib/ads-products";
import type { RowProduct } from "./use-ads-and-products";

/** The limit sits here on the bar, unless the cost runs far past it. */
const LIMIT_AT = 0.7;

function Why({ limit }: { limit: Extract<AdLimit, { amount: number }> }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const text =
        limit.kind === "estimate"
            ? t("adsPage.limit.whyEstimate", { share: Math.round(limit.paidShare * 100) })
            : t("adsPage.limit.why", {
                  ended: formatWhole(limit.from.ended),
                  paid: formatWhole(limit.from.paid),
                  refused: formatWhole(limit.from.refused),
                  cancelled: formatWhole(limit.from.cancelled),
              });
    return <InfoTip text={text} textDir={dir} align="end" />;
}

/** Under an ad's cost per order: how close it is to the most its product can pay, and why that much. */
export function AdLimitLine({ answer }: { answer: RowProduct }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const { limit, reading, product } = answer;
    if (limit === null) return null;
    if (limit.kind === "noCost") {
        return product ? (
            <Link
                href={`/products/${product.id}/edit`}
                className="mt-1 block w-fit text-left text-[12px] font-medium text-foreground underline decoration-foreground/30 underline-offset-4 hover:decoration-current"
                dir={dir}
            >
                {t("adsPage.limit.noCost")}
            </Link>
        ) : null;
    }
    if (limit.kind === "tooFew") {
        return <p className="mt-1 text-left text-[12px] text-muted" dir={dir}>{t("adsPage.limit.tooFew")}</p>;
    }
    if (limit.amount <= 0) {
        return (
            <p className="mt-1 flex items-center gap-1 text-left text-[12px] text-muted">
                <span dir={dir}>{t("adsPage.limit.none")}</span>
                <Why limit={limit} />
            </p>
        );
    }

    const cost = reading?.cost ?? null;
    const full = Math.max(limit.amount / LIMIT_AT, (cost ?? 0) * 1.08);
    return (
        <div className="mt-1.5 w-[150px]">
            <div className="relative h-1.5 rounded-full bg-stone-500/12" aria-hidden="true">
                {cost !== null && (
                    <div
                        className="h-1.5 rounded-full"
                        style={{ width: `${Math.max((cost / full) * 100, 3)}%`, background: cost <= limit.amount ? PROFIT_COLOR : LOSS_COLOR }}
                    />
                )}
                <span className="absolute -inset-y-1 w-0.5 rounded-full bg-foreground" style={{ left: `${(limit.amount / full) * 100}%` }} />
            </div>
            <p className="mt-1.5 flex items-center gap-1 text-left text-[12px] text-muted">
                <span className="tabular-nums" dir={dir}>
                    {t(limit.kind === "estimate" ? "adsPage.limit.about" : "adsPage.limit.is", { amount: formatWhole(limit.amount) })}
                </span>
                <Why limit={limit} />
            </p>
        </div>
    );
}
