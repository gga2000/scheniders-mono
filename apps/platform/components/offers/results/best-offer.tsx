"use client";

import { Trophy } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import type { ResultRow } from "@/lib/offers/offer-results";
import { cn } from "@/lib/utils";
import { CARD } from "../offers-ui";
import { MoneyFigure } from "./money-figure";
import { OutcomeBar } from "./outcome-bar";
import type { ResultFace } from "./use-result-face";

/** The offer that left the shop the most, with its photo. Opens its orders. */
export function BestOffer({ row, face, onOpen }: { row: ResultRow; face: ResultFace; onOpen: () => void }) {
    const { t } = useLanguage();
    return (
        <button type="button" onClick={onOpen} className={cn(CARD, "group flex min-w-0 flex-col gap-4 p-5 text-left hover:border-[var(--ink)]/50")} data-testid="offer-results-best">
            <span className="flex items-center gap-2 text-sm font-black text-foreground">
                <Trophy className="h-4 w-4" aria-hidden="true" />
                {t("offers.res.best")}
            </span>
            <span className="line-clamp-2 text-left text-base font-bold leading-6 text-foreground" dir="auto">
                {face.title}
            </span>
            <span className="mt-auto flex min-w-0 items-end gap-5">
                {face.picture(148)}
                <span className="flex min-w-0 flex-1 flex-col gap-4">
                    <OutcomeBar counts={row} className="h-2.5" />
                    <span className="text-xs font-bold text-foreground" dir="auto">
                        {t("offers.res.nOrders", { n: row.orders.toLocaleString("en-US") })}
                    </span>
                    <span className="flex flex-col gap-1.5">
                        <span className="text-xs font-semibold text-muted">{row.kept === null ? t("offers.res.o.delivered") : t("offers.res.kept")}</span>
                        <span className="text-[26px] font-black leading-none tracking-[-0.03em] tabular-nums text-foreground">
                            {row.kept === null ? row.delivered.toLocaleString("en-US") : <MoneyFigure amount={row.kept} />}
                        </span>
                    </span>
                </span>
            </span>
        </button>
    );
}
