import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/use-auth";
import { readTenantMembers, tenantMembersKey, type TenantMember } from "@/lib/frame-reads";

export type { TenantMember };

/**
 * All active members of the current tenant with their profile.
 * Authoritative source for resolving chat sender names/avatars (covers
 * offline users, unlike presence), for @mention pickers and for who is
 * shown online.
 *
 * Filtered to the current tenant here, not left to RLS: the tenant_members
 * SELECT policy returns the rows of every shop the caller belongs to
 * (get_user_tenant_ids), so a member of two shops saw both teams. The query
 * waits for the tenant and keys on it, so one shop's team is never shown
 * for another.
 */
export function useTenantMembers() {
    const { user, tenantId } = useAuth();
    return useQuery({
        queryKey: tenantMembersKey(tenantId),
        enabled: !!user?.id && !!tenantId,
        staleTime: 60_000,
        queryFn: async (): Promise<TenantMember[]> => {
            if (!tenantId) return [];
            return readTenantMembers(supabase, tenantId);
        },
    });
}
