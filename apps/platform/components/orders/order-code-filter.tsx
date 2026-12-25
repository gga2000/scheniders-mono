"use client";

import { ChevronDown, TicketPercent } from "lucide-react";
import { useLanguage } from "@/hooks/use-language";
import { ANY_CODE, type CodeSummary } from "@/lib/orders/code-marks";

interface OrderCodeFilterProps {
    summary: CodeSummary;
    selected: string | undefined;
    /** The pick's name, also when no order in view carries it. */
    selectedName: string | null;
    onSelect: (pick: string | undefined) => void;
    /** Hide the order counts: the view they would describe is not the list on screen. */
    countsHidden: boolean;
}

/** One more pick in the «فلتر» panel: the orders of one code, link or creator. */
export function OrderCodeFilter({ summary, selected, selectedName, onSelect, countsHidden }: OrderCodeFilterProps) {
    const { t } = useLanguage();
    const count = (n: number) => (countsHidden ? "" : ` (${n})`);
    const listed = !selected || selected === ANY_CODE || [...summary.partners, ...summary.codes].some((c) => c.key === selected);
    return (
        <div data-testid="order-code-filter">
            <label htmlFor="order-code-filter" className="text-xs text-muted font-medium block mb-1.5">{t("orders.code.filter")}</label>
            <div className="relative">
                <TicketPercent className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted" />
                <select
                    id="order-code-filter"
                    value={selected ?? ""}
                    onChange={(e) => onSelect(e.target.value || undefined)}
                    className="w-full pl-10 pr-9 py-2.5 bg-[var(--background)] border border-[var(--card-border)] rounded-xl text-foreground focus:outline-none focus:ring-2 focus:ring-[var(--pastel-yellow)] transition-all appearance-none cursor-pointer"
                >
                    <option value="">{t("orders.code.all")}{count(summary.total)}</option>
                    <option value={ANY_CODE}>{t("orders.code.any")}{count(summary.withCode)}</option>
                    {!listed && selected && <option value={selected}>{selectedName ?? t("orders.code.gone")}{count(0)}</option>}
                    {summary.partners.length > 0 && (
                        <optgroup label={t("orders.code.partners")}>
                            {summary.partners.map((c) => <option key={c.key} value={c.key}>{c.name}{count(c.orders)}</option>)}
                        </optgroup>
                    )}
                    {summary.codes.length > 0 && (
                        <optgroup label={t("orders.code.codes")}>
                            {summary.codes.map((c) => <option key={c.key} value={c.key}>{c.name}{count(c.orders)}</option>)}
                        </optgroup>
                    )}
                </select>
                <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted pointer-events-none" />
            </div>
        </div>
    );
}
