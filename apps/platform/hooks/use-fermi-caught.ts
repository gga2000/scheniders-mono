"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { useAuth } from "@/hooks/use-auth";
import { caughtLines, caughtRowSchema, caughtSince } from "@/lib/fermi-caught";
import { supabase } from "@/lib/supabase";

/** The week's repeats, risky customers and self-confirmed orders of the active shop. */
export function useFermiCaught() {
    const { session, clientReady, tenantId } = useAuth();
    return useQuery({
        queryKey: ["fermi-caught", tenantId],
        enabled: !!session && clientReady && !!tenantId,
        staleTime: 5 * 60_000,
        queryFn: async () => {
            if (!tenantId) throw new Error("fermi_caught asked without a shop");
            const { data, error } = await supabase.rpc("fermi_caught", { p_tenant_id: tenantId, p_from: caughtSince(Date.now()) });
            if (error) throw error;
            return caughtLines(z.array(caughtRowSchema).parse(data ?? []));
        },
    });
}
