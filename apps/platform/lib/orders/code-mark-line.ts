import type { CodeMark } from "./code-marks";

/** What the creator gets from this order, in words; null where no creator (or no right to see it). */
export function commissionLine(mark: CodeMark, t: (key: string, vars?: Record<string, string | number>) => string): string | null {
    if (!mark.partner_id || mark.commission === null) return null;
    if (mark.own_order) return t("orders.code.commission.own");
    return t(`orders.code.commission.${mark.outcome}`, { amount: mark.commission.toLocaleString("en-US") });
}
