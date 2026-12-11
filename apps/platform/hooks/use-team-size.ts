"use client";

import { useQuery } from "@tanstack/react-query";
import { z } from "zod";
import { useAuth } from "@/components/auth/auth-provider";
import { supabase } from "@/lib/supabase";

const SeatsSchema = z.object({ used: z.number() }).nullable();

/** team_seats(tenant): the people on the team now, the owner included; null until read. */
export function useTeamSize(): number | null {
    const { tenantId } = useAuth();
    const query = useQuery({
        queryKey: ["team-seats", tenantId],
        enabled: !!tenantId,
        staleTime: 5 * 60_000,
        queryFn: async () => {
            const { data, error } = await supabase.rpc("team_seats", { _tenant_id: tenantId ?? "" });
            if (error) throw error;
            return SeatsSchema.parse(data)?.used ?? null;
        },
    });
    return query.data ?? null;
}
