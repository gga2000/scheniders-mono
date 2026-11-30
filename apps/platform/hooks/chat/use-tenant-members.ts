import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/hooks/use-auth";

export interface TenantMember {
    user_id: string;
    display_name: string;
    avatar_url: string | null;
    role: string;
}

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
        queryKey: ["chat", "tenant-members", tenantId],
        enabled: !!user?.id && !!tenantId,
        staleTime: 60_000,
        queryFn: async (): Promise<TenantMember[]> => {
            if (!tenantId) return [];
            const { data, error } = await supabase
                .from("tenant_members")
                // tenant_members has TWO FKs to user_profiles (user_id + invited_by),
                // so the embed MUST name the constraint or PostgREST errors on ambiguity.
                .select("user_id, status, user_profiles!tenant_members_user_id_fkey(display_name, avatar_url, role)")
                .eq("tenant_id", tenantId)
                .eq("status", "active");
            if (error) throw error;
            // The browser client is untyped here, so the embedded relation comes
            // back as `unknown`; cast to a narrow row shape and normalize.
            type Profile = { display_name: string | null; avatar_url: string | null; role: string | null };
            type Row = { user_id: string; user_profiles: Profile | Profile[] };
            return ((data ?? []) as unknown as Row[]).map((r) => {
                const p = Array.isArray(r.user_profiles) ? r.user_profiles[0] : r.user_profiles;
                return {
                    user_id: r.user_id,
                    display_name: p?.display_name ?? "Teammate",
                    avatar_url: p?.avatar_url ?? null,
                    role: p?.role ?? "member",
                };
            });
        },
    });
}
