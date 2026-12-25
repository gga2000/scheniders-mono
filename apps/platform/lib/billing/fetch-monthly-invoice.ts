import type { SupabaseClient } from "@supabase/supabase-js";
import type { WalletTransaction } from "@/hooks/use-billing";
import { SHOP_IDENTITY_COLUMNS, shopIdentityFromRow, type ShopIdentityRow } from "@scheniders/shared";
import { buildMonthlyInvoice, monthRange, openingBalanceFrom, type BalanceRow, type MonthlyInvoice } from "./monthly-invoice";

const PAGE = 1000;
/** Rows read back from the month's start for its opening balance; one page is enough unless a bulk delivery shares one time. */
const OPENING_PAGE = 200;

/** The shop's balance when the month began. */
async function fetchOpeningBalance(client: SupabaseClient, tenantId: string, start: string): Promise<number> {
    const rows: BalanceRow[] = [];
    for (;;) {
        const { data, error } = await client
            .from("wallet_transactions")
            .select("amount_iqd, balance_after_iqd, created_at")
            .eq("tenant_id", tenantId)
            // A gift row (free days) moves no money and keeps the balance it read
            // when staff gave it, which a fee writing at that moment can make stale.
            .neq("type", "gift")
            .lt("created_at", start)
            .order("created_at", { ascending: false })
            .order("id", { ascending: false })
            .range(rows.length, rows.length + OPENING_PAGE - 1);
        if (error) throw error;
        const page = (data ?? []) as BalanceRow[];
        rows.push(...page);
        const opening = openingBalanceFrom(rows, page.length < OPENING_PAGE);
        if (opening !== null) return opening;
    }
}

/** One Baghdad month of a wallet: every movement, oldest first, and the balance it began with. */
export interface WalletMonth {
    transactions: WalletTransaction[];
    openingBalance: number;
}

/**
 * Reads one Baghdad month of the tenant's wallet rows (RLS limits them to the
 * caller's own store). A busy month has more rows than one PostgREST page, so
 * it reads page by page.
 */
export async function fetchWalletMonth(client: SupabaseClient, tenantId: string, month: string): Promise<WalletMonth> {
    const { start, end } = monthRange(month);
    const openingBalance = fetchOpeningBalance(client, tenantId, start);

    const transactions: WalletTransaction[] = [];
    const readRows = async () => {
        for (let from = 0; ; from += PAGE) {
            const { data, error } = await client
                .from("wallet_transactions")
                .select("*")
                .eq("tenant_id", tenantId)
                .gte("created_at", start)
                .lt("created_at", end)
                .order("created_at", { ascending: true })
                .order("id", { ascending: true })
                .range(from, from + PAGE - 1);
            if (error) throw error;
            const rows = (data ?? []) as WalletTransaction[];
            transactions.push(...rows);
            if (rows.length < PAGE) return;
        }
    };
    const [opening] = await Promise.all([openingBalance, readRows()]);
    return { transactions, openingBalance: opening };
}

/** One month of the wallet summed into an invoice, under the shop's name. */
export async function fetchMonthlyInvoice(
    client: SupabaseClient,
    tenant: { id: string; displayId: number | null },
    month: string,
): Promise<MonthlyInvoice> {
    const [{ data: store, error: storeError }, wallet] = await Promise.all([
        client.from("tenants").select(SHOP_IDENTITY_COLUMNS).eq("id", tenant.id).single(),
        fetchWalletMonth(client, tenant.id, month),
    ]);
    if (storeError) throw storeError;

    return buildMonthlyInvoice({
        month,
        // The name the live store shows, else the sign-up one (packages/shared shop-identity).
        storeName: shopIdentityFromRow(store as ShopIdentityRow).name,
        displayId: tenant.displayId,
        ...wallet,
    });
}
