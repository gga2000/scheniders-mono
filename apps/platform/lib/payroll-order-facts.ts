import { z } from "zod";
import { supabase } from "@/lib/supabase";

const byEmployee = z.record(z.string(), z.array(z.string()));

/** Answer of `payroll_order_facts`: each list is keyed by employee id. */
const factsSchema = z.object({
    settled: byEmployee,
    late: byEmployee,
    returned: byEmployee,
    till_days: byEmployee,
});

export interface PayrollOrderFacts {
    /** Orders a payroll already paid this person for, or counted for someone else. */
    settled: ReadonlyMap<string, ReadonlySet<string>>;
    /** Orders finished on or before the person's last paid day that no payroll paid. */
    late: ReadonlyMap<string, ReadonlySet<string>>;
    /** Return orders made after the payroll that paid the original. */
    returned: ReadonlyMap<string, ReadonlySet<string>>;
    /** Baghdad days the person clocked in or sold at a till. */
    tillDays: ReadonlyMap<string, ReadonlySet<string>>;
}

export const NO_PAYROLL_ORDER_FACTS: PayrollOrderFacts = {
    settled: new Map(), late: new Map(), returned: new Map(), tillDays: new Map(),
};

const toSets = (lists: Record<string, string[]>): ReadonlyMap<string, ReadonlySet<string>> =>
    new Map(Object.entries(lists).map(([id, items]) => [id, new Set(items)]));

/** The API's code for a database function (or argument list) it does not have. */
export const RPC_MISSING = "PGRST202";

/** What earlier payrolls already paid, per employee, for orders completed from `from` to `to` (Baghdad days). */
export async function fetchPayrollOrderFacts(tenantId: string, from: string, to: string): Promise<PayrollOrderFacts> {
    const { data, error } = await supabase.rpc("payroll_order_facts", { p_tenant_id: tenantId, p_from: from, p_to: to });
    // The page can be live minutes before its database function: count by period, as it did.
    if (error?.code === RPC_MISSING) return NO_PAYROLL_ORDER_FACTS;
    if (error) throw new Error(error.message);
    const facts = factsSchema.parse(data);
    return {
        settled: toSets(facts.settled),
        late: toSets(facts.late),
        returned: toSets(facts.returned),
        tillDays: toSets(facts.till_days),
    };
}
