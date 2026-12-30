"use client";

import type { ReactNode } from "react";
import { QuietLink } from "@/components/layout/quiet-link";
import { useLanguage, useTextDir } from "@/hooks/use-language";
import { useWholesaleReport } from "@/hooks/use-wholesale";
import { LOSS_COLOR, PROFIT_COLOR } from "./colors";
import { Money, useMoneyText } from "./money";
import { CARD_LINK, SummaryCard } from "./summary-card";

/**
 * What the shop sold to other shops in the period. It stands on its own and
 * says so: a wholesale list is no order, so nothing above counts it.
 */
export function WholesaleCard({ from, to }: { from: string; to: string }) {
    const { t } = useLanguage();
    const dir = useTextDir();
    const money = useMoneyText();
    const read = useWholesaleReport(from, to);
    const report = read.data;

    let body: ReactNode;
    if (report) {
        const sold = report.sold - report.returned;
        const earned = sold - report.cost;
        body = (
            <dl className="grid grid-cols-2 gap-x-6 gap-y-5 max-md:gap-x-3 lg:grid-cols-4">
                <Cell name={t("wholesale.fin.sold")} value={sold} notes={[t("wholesale.fin.lists", { count: report.lists }), report.returned > 0 && t("wholesale.fin.back", { amount: money(report.returned) })]} />
                <Cell
                    name={earned < 0 ? t("wholesale.fin.lost") : t("wholesale.fin.earned")} value={earned} color={earned < 0 ? LOSS_COLOR : earned > 0 ? PROFIT_COLOR : undefined}
                    notes={[t("wholesale.fin.cost", { amount: money(report.cost) }), report.pieces_without_cost > 0 && t("wholesale.fin.noCost", { count: report.pieces_without_cost })]}
                />
                <Cell name={t("wholesale.fin.paid")} value={report.paid} />
                <Cell name={t("wholesale.fin.owed")} value={report.owed_now} />
            </dl>
        );
    } else if (read.isError) {
        body = (
            <div role="alert" className="flex flex-wrap items-center gap-x-4 gap-y-2 text-[13px]">
                <p className="text-left text-foreground" dir={dir}>{t("wholesale.readFailed")}</p>
                <button type="button" onClick={() => void read.refetch()} disabled={read.isFetching} className={CARD_LINK}>{t("wholesale.retry")}</button>
            </div>
        );
    } else body = <div aria-busy="true" className="h-[72px] animate-pulse rounded-xl bg-foreground/[0.05]" />;

    return (
        <SummaryCard
            title={t("nav.groupWholesale")}
            textDir={dir}
            testId="finance-wholesale"
            action={<QuietLink href="/wholesale/money" className={CARD_LINK}>{t("wholesale.fin.open")}</QuietLink>}
            footer={<p className="text-left text-[13px] text-muted" dir={dir}>{t("wholesale.fin.apart")}</p>}
        >
            {body}
        </SummaryCard>
    );
}

function Cell({ name, value, color, notes = [] }: { name: string; value: number; color?: string; notes?: (string | false)[] }) {
    const dir = useTextDir();
    return (
        <div className="min-w-0">
            <dt className="text-left text-[13px] text-muted" dir={dir}>{name}</dt>
            <dd className="mt-1.5 text-[24px] font-bold leading-none tracking-[-0.02em] text-foreground max-md:text-[19px]" style={{ color }}><Money value={value} /></dd>
            {notes.map((note) => note && <dd key={note} className="mt-1.5 text-left text-[12.5px] text-muted" dir={dir}>{note}</dd>)}
        </div>
    );
}
