"use client";

import { useExpenseCategoryLabel } from "@/hooks/use-expense-category-label";
import type { CategoryTotal } from "@/lib/finance/expense-ledger";
import { BarList } from "../bar-list";
import { EXPENSE_COLORS } from "../colors";
import { Money } from "../money";

/** One bar per kind of cost, the biggest first. */
export function ExpenseKinds({ kinds, total }: { kinds: readonly CategoryTotal[]; total: number }) {
    const categoryLabel = useExpenseCategoryLabel();
    return (
        <BarList
            rows={kinds.map(({ category, amount }) => ({
                key: category,
                label: categoryLabel(category),
                amount,
                color: EXPENSE_COLORS[category],
                value: <Money value={amount} />,
                aside: total > 0 ? `${Math.round((amount / total) * 100)}%` : null,
            }))}
        />
    );
}
