import type { CostLineId } from "@/lib/finance/summary";
import type { ExpenseCategory } from "@/types/expense";

/**
 * One colour per kind of money, the same in the statement, the chart and the
 * small cards, so a colour always means the same thing on the page. Mid-tones
 * that hold on both the light and the dark card.
 */
export const PROFIT_COLOR = "#13a06a";
export const LOSS_COLOR = "#e1486a";

export const COST_COLORS: Record<CostLineId, string> = {
    product_cost: "#e79a1b",
    ads: "#4f63d8",
    delivery: "#0e9aa7",
    refunds: "#e1486a",
    other: "#8f8a84",
    salaries: "#8a63d2",
};

/** The kinds of expense, in the statement's colours where the statement has the same cost. */
export const EXPENSE_COLORS: Record<ExpenseCategory, string> = {
    product_cost: COST_COLORS.product_cost,
    marketing: COST_COLORS.ads,
    shipping: COST_COLORS.delivery,
    packaging: "#8a63d2",
    sample_vial: "#4aa3c7",
    sample_perfume: "#c65f9b",
    thank_you_cards: "#5f9e6e",
    sweets: "#d9772f",
    other: COST_COLORS.other,
};
