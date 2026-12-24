"use client";

import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import type { UserRole } from "@/lib/permissions";
import { setMemberActive } from "@/lib/team-admin-client";
import { laterSignIn, loadLastSignIns } from "@/lib/team-last-sign-ins";
import { useAuth } from "@/components/auth/auth-provider";
import { useLanguage } from "@/hooks/use-language";
import { toast } from "@/hooks/use-toast";
import type { UserProfile } from "./team-shared";

/** The shop's members, newest first, and pausing or restarting one of them. */
export function useTeamMembers() {
    const { tenantId } = useAuth();
    const { t } = useLanguage();
    const [members, setMembers] = useState<UserProfile[]>([]);
    const [loading, setLoading] = useState(true);
    /** The admin being paused, while the caller confirms it is them. */
    const [pausingAdmin, setPausingAdmin] = useState<string | null>(null);

    // The role shown and edited is the per-store tenant_members.role, not the
    // global user_profiles.role.
    const reload = useCallback(async () => {
        if (!tenantId) return;
        try {
            setLoading(true);
            const [{ data, error }, signIns] = await Promise.all([
                supabase
                    .from("tenant_members")
                    // Two FKs to user_profiles (user_id + invited_by): name the constraint.
                    .select("role, user_profiles!tenant_members_user_id_fkey(*)")
                    .eq("tenant_id", tenantId)
                    .eq("status", "active"),
                // Last sign-in by any method, not only the ones the browser saw (C9).
                loadLastSignIns(tenantId),
            ]);

            if (error) throw error;
            // The browser client is untyped, so the embed comes back as `unknown`.
            type Row = { role: UserRole; user_profiles: UserProfile | UserProfile[] | null };
            const rows = ((data ?? []) as unknown as Row[]).flatMap((r) => {
                const p = Array.isArray(r.user_profiles) ? r.user_profiles[0] : r.user_profiles;
                return p ? [{ ...p, role: r.role, last_login_at: laterSignIn(p.last_login_at, signIns.get(p.id)) }] : [];
            });
            rows.sort((a, b) => b.created_at.localeCompare(a.created_at));
            setMembers(rows);
        } catch (err) {
            console.error("Error fetching users:", err);
        } finally {
            setLoading(false);
        }
    }, [tenantId]);

    useEffect(() => {
        void reload();
    }, [reload]);

    // Pausing an admin asks to confirm it is you first, and the change goes
    // again with the proof.
    const toggleActive = async (userId: string, isActive: boolean, stepUpToken?: string) => {
        if (!tenantId) return;
        try {
            const change = await setMemberActive(tenantId, userId, !isActive, stepUpToken);
            if (!change.ok && change.reason === "step_up") {
                setPausingAdmin(userId);
                return;
            }
            if (!change.ok) {
                toast.error(t(change.reason === "full" ? "team.err.full" : "team.err.status"));
                return;
            }
            setMembers((prev) => prev.map((u) => (u.id === userId ? { ...u, is_active: !isActive } : u)));
        } catch (err) {
            console.error("Error toggling status:", err);
            toast.error(t("team.err.status"));
        }
    };

    return { members, loading, reload, toggleActive, pausingAdmin, setPausingAdmin };
}
