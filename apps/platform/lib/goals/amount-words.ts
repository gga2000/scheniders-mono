import { formatIQDText } from "@/lib/utils";
import type { MonthGoalKind } from "./month-goal";

type Translate = (key: string, vars?: Record<string, string | number>) => string;

/** So much of a goal, with its unit: «640 طلب», «12,500,000 د.ع». */
export const amountWords = (t: Translate, kind: MonthGoalKind, amount: number): string =>
    kind === "sales" ? formatIQDText(amount) : t("records.monthOrders", { count: amount });

/** An amount to choose by, short: 640 alone, 12.5 and «مليون». */
export function shortAmount(t: Translate, kind: MonthGoalKind, amount: number): { number: string; unit: string | null } {
    const cut = (by: number) => amount / by;
    const write = (n: number) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });
    if (kind === "orders" || amount < 1_000) return { number: write(amount), unit: null };
    const [by, unit] = amount >= 1_000_000 ? [1_000_000, "month.unit.million"] : [1_000, "month.unit.thousand"];
    return { number: write(cut(by)), unit: t(unit, { count: cut(by) }) };
}

/** The same in a line of text: «12.5 مليون». */
export function shortAmountWords(t: Translate, kind: MonthGoalKind, amount: number): string {
    const { number, unit } = shortAmount(t, kind, amount);
    return unit ? `${number} ${unit}` : number;
}
