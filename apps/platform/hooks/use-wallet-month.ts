import { useQuery } from "@tanstack/react-query";
import { fetchWalletMonth } from "@/lib/billing/fetch-monthly-invoice";
import { supabase } from "@/lib/supabase";

/** One Baghdad month of the shop's wallet, read once `wanted`. A month that is over does not change, so it is read once. */
export function useWalletMonth(tenantId: string, month: string, current: boolean, wanted: boolean) {
    return useQuery({
        // Under the wallet_transactions key, so a top-up or plan change that refreshes it refreshes this too.
        queryKey: ["wallet_transactions", tenantId, month],
        queryFn: () => fetchWalletMonth(supabase, tenantId, month),
        staleTime: current ? 60_000 : Infinity,
        enabled: wanted,
    });
}
