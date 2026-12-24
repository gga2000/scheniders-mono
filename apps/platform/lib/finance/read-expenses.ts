import { supabase } from "@/lib/supabase";
import { fetchAllPages } from "@/lib/repositories/fetch-all-pages";
import type { Expense, ExpenseCategory } from "@/types/expense";

export interface ExpenseFilters {
    /** Baghdad days (YYYY-MM-DD), both included. */
    startDate?: string;
    endDate?: string;
    category?: ExpenseCategory;
}

/**
 * Every expense of one shop, newest day first. It names the shop, because RLS
 * lets a member of two shops read both, and walks every page, because the API
 * answers 1,000 rows at most and a total over part of them is wrong.
 */
export function readExpenses(tenantId: string, { startDate, endDate, category }: ExpenseFilters): Promise<Expense[]> {
    return fetchAllPages<Expense>((from, to) => {
        let query = supabase.from("expenses").select("*").eq("tenant_id", tenantId);
        if (startDate) query = query.gte("expense_date", startDate);
        if (endDate) query = query.lte("expense_date", endDate);
        if (category) query = query.eq("category", category);
        return query.order("expense_date", { ascending: false }).order("id").range(from, to);
    });
}
