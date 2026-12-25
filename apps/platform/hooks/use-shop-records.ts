"use client";

import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/components/auth/auth-provider";
import { readShopRecords, shopRecordsKey } from "@/lib/goals/records";
import { supabase } from "@/lib/supabase";
import { useShopDay } from "./use-shop-day";

/** The shop's records up to yesterday. They change only with the day, so each device reads them once a day. */
export function useShopRecords() {
    const { tenantId } = useAuth();
    const { data: day } = useShopDay();
    const today = day?.day;
    return useQuery({
        queryKey: shopRecordsKey(tenantId, today),
        queryFn: () => {
            if (!tenantId || !today) throw new Error("records were asked for without a shop or its day");
            return readShopRecords(supabase, tenantId, today);
        },
        enabled: !!tenantId && !!today,
        staleTime: Infinity,
    });
}
